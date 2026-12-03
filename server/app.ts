import { randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type NextFunction, type Request, type Response } from 'express';
import multer from 'multer';
import { z } from 'zod';
import {
  clearAdminSession,
  createAdminSession,
  ORGANIZER_USERS_LOCK_ID,
  requireAdminRole,
  requireAdminSession,
  resolveAdminSession,
  startAdminSession,
} from './admin-auth.js';
import { accountDataRouter, accountRouter } from './account-routes.js';
import { createOpaqueToken, hashPassword, hashOpaqueToken, requireCustomer } from './customer-auth.js';
import { pool } from './db.js';
import { EmailDeliveryError, sendEmail } from './email.js';
import {
  buildTicketEmail,
  resolveSiteUrl,
  type EmailOrder,
} from './ticket-email.js';

export const app = express();
app.use(express.json({ limit: '64kb' }));
const uploadsDirectory = fileURLToPath(new URL('../uploads/', import.meta.url));
const productUploadsDirectory = join(uploadsDirectory, 'products');
app.use('/uploads', express.static(uploadsDirectory, { dotfiles: 'deny', index: false }));
app.use('/api/auth', accountRouter);
app.use('/api/account', accountDataRouter);

type AsyncHandler = (req: Request, res: Response) => Promise<void>;

function route(handler: AsyncHandler) {
  return (req: Request, res: Response, next: NextFunction) => {
    void handler(req, res).catch(next);
  };
}

function errorResponse(
  res: Response,
  status: number,
  error: string,
  message: string,
  extras: Record<string, unknown> = {},
) {
  res.status(status).json({ error, message, ...extras });
}

function validationErrors(error: z.ZodError) {
  const fieldErrors: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join('.') || 'form';
    if (!fieldErrors[key]) fieldErrors[key] = issue.message;
  }
  return fieldErrors;
}

const MAX_PRODUCT_IMAGES = 8;
const MAX_PRODUCT_IMAGE_SIZE = 5 * 1024 * 1024;
const productImageUpload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: MAX_PRODUCT_IMAGE_SIZE,
    files: MAX_PRODUCT_IMAGES,
    fields: 2,
    fieldSize: 64 * 1024,
  },
});

function parseProductMultipart(req: Request, res: Response, next: NextFunction) {
  if (!req.is('multipart/form-data')) {
    next();
    return;
  }
  productImageUpload.array('images', MAX_PRODUCT_IMAGES)(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }
    if (error instanceof multer.MulterError) {
      const tooLarge = error.code === 'LIMIT_FILE_SIZE';
      errorResponse(
        res,
        tooLarge ? 413 : 422,
        tooLarge ? 'PRODUCT_IMAGE_TOO_LARGE' : 'PRODUCT_IMAGE_UPLOAD_INVALID',
        tooLarge
          ? 'Each product image must be 5 MB or smaller.'
          : `Upload no more than ${MAX_PRODUCT_IMAGES} images at a time.`,
      );
      return;
    }
    next(error);
  });
}

const productImageUrlSchema = z.string().trim().min(1).max(1000)
  .refine(
    (value) => /^https?:\/\/\S+$/i.test(value)
      || /^\/uploads\/products\/[a-f0-9-]{36}\.(?:jpg|png|webp|gif)$/i.test(value),
    'Use an HTTP(S) image link or upload an image file.',
  );
const productImageManifestSchema = z.array(z.discriminatedUnion('type', [
  z.object({ type: z.literal('url'), url: productImageUrlSchema }),
  z.object({ type: z.literal('upload') }),
])).max(MAX_PRODUCT_IMAGES, `A product can have up to ${MAX_PRODUCT_IMAGES} images.`);

interface PendingProductImage {
  path: string;
  buffer: Buffer;
}

interface PreparedProduct {
  product: z.infer<typeof productSchema>;
  pendingImages: PendingProductImage[];
}

function getUploadedImageExtension(file: Express.Multer.File): string | null {
  const { buffer, mimetype } = file;
  if (mimetype === 'image/jpeg' && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff) {
    return 'jpg';
  }
  if (mimetype === 'image/png' && buffer.subarray(0, 8).equals(
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
  )) {
    return 'png';
  }
  if (
    mimetype === 'image/webp'
    && buffer.toString('ascii', 0, 4) === 'RIFF'
    && buffer.toString('ascii', 8, 12) === 'WEBP'
  ) {
    return 'webp';
  }
  if (
    mimetype === 'image/gif'
    && (buffer.toString('ascii', 0, 6) === 'GIF87a' || buffer.toString('ascii', 0, 6) === 'GIF89a')
  ) {
    return 'gif';
  }
  return null;
}

function parseProductSubmission(req: Request, res: Response): PreparedProduct | null {
  let rawProduct: unknown = req.body;
  const pendingImages: PendingProductImage[] = [];

  if (req.is('multipart/form-data')) {
    if (typeof req.body.product !== 'string' || typeof req.body.imageManifest !== 'string') {
      errorResponse(res, 422, 'VALIDATION_FAILED', 'Product details and an image list are required.');
      return null;
    }

    let submittedProduct: unknown;
    let submittedManifest: unknown;
    try {
      submittedProduct = JSON.parse(req.body.product);
      submittedManifest = JSON.parse(req.body.imageManifest);
    } catch {
      errorResponse(res, 422, 'VALIDATION_FAILED', 'Product details or image list are not valid JSON.');
      return null;
    }
    if (!submittedProduct || typeof submittedProduct !== 'object' || Array.isArray(submittedProduct)) {
      errorResponse(res, 422, 'VALIDATION_FAILED', 'Product details must be an object.');
      return null;
    }

    const manifest = productImageManifestSchema.safeParse(submittedManifest);
    if (!manifest.success) {
      errorResponse(res, 422, 'VALIDATION_FAILED', 'Check the product image links.', {
        fieldErrors: validationErrors(manifest.error),
      });
      return null;
    }

    const uploadedFiles = Array.isArray(req.files) ? req.files : [];
    const expectedUploads = manifest.data.filter((image) => image.type === 'upload').length;
    if (expectedUploads !== uploadedFiles.length) {
      errorResponse(res, 422, 'PRODUCT_IMAGE_UPLOAD_INVALID', 'The selected product images could not be matched.');
      return null;
    }

    let fileIndex = 0;
    const imageUrls = manifest.data.map((image) => {
      if (image.type === 'url') return image.url;
      const file = uploadedFiles[fileIndex];
      fileIndex += 1;
      const extension = getUploadedImageExtension(file);
      if (!extension) return null;
      const filename = `${randomUUID()}.${extension}`;
      pendingImages.push({
        path: join(productUploadsDirectory, filename),
        buffer: file.buffer,
      });
      return `/uploads/products/${filename}`;
    });
    if (imageUrls.some((url) => url === null)) {
      errorResponse(res, 422, 'PRODUCT_IMAGE_TYPE_INVALID', 'Use valid JPEG, PNG, WebP or GIF image files.');
      return null;
    }
    rawProduct = { ...submittedProduct, imageUrls };
  }

  const parsed = productSchema.safeParse(rawProduct);
  if (!parsed.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', 'Check the highlighted product fields.', {
      fieldErrors: validationErrors(parsed.error),
    });
    return null;
  }
  return { product: parsed.data, pendingImages };
}

async function removePendingProductImages(images: PendingProductImage[]) {
  await Promise.all(images.map(async ({ path }) => {
    try {
      await unlink(path);
    } catch (error) {
      if ((error as NodeJS.ErrnoException).code !== 'ENOENT') throw error;
    }
  }));
}

async function persistPendingProductImages(images: PendingProductImage[]) {
  if (images.length === 0) return;
  await mkdir(productUploadsDirectory, { recursive: true });
  const saved: PendingProductImage[] = [];
  try {
    for (const image of images) {
      await writeFile(image.path, image.buffer, { flag: 'wx' });
      saved.push(image);
    }
  } catch (error) {
    await removePendingProductImages(saved);
    throw error;
  }
}

const eventColumns = `
  e.id, e.slug, e.title, e.tagline, e.description, e.venue, e.city, e.timezone,
  e.starts_at, e.ends_at, e.hero_image_url, e.image_urls, e.accent, e.status,
  coalesce(
    json_agg(json_build_object(
      'id', t.id, 'event_id', t.event_id, 'name', t.name,
      'description', t.description, 'price_cents', t.price_cents,
      'capacity', t.capacity, 'sold', t.sold, 'kind', t.kind, 'sort_order', t.sort_order
    ) order by t.sort_order, t.name) filter (where t.id is not null),
    '[]'::json
  ) as ticket_tiers
`;
const productColumns = `
  id, slug, name, category, description, price_cents as "priceCents",
  stock_quantity as "stockQuantity", image_urls as "imageUrls", status
`;

app.get('/api/health', route(async (_req, res) => {
  await pool.query('select 1');
  res.json({ status: 'ok' });
}));

const refundDecisionSchema = z.object({
  status: z.enum(['approved', 'rejected', 'completed']),
  adminNote: z.string().trim().max(1000).default(''),
});

app.patch('/api/admin/refund-requests/:id', requireAdminSession, route(async (req, res) => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  const parsedBody = refundDecisionSchema.safeParse(req.body);
  if (!parsedId.success || !parsedBody.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', 'Choose a valid refund decision.');
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('begin');
    const request = await client.query(
      `select rr.id, rr.order_id, rr.status, o.status as order_status
       from public.refund_requests rr
       join public.orders o on o.id = rr.order_id
       where rr.id = $1 for update of rr, o`,
      [parsedId.data],
    );
    if (!request.rows[0]) {
      await client.query('rollback');
      errorResponse(res, 404, 'REFUND_REQUEST_NOT_FOUND', 'That refund request no longer exists.');
      return;
    }
    if (request.rows[0].order_status !== 'paid') {
      await client.query('rollback');
      errorResponse(res, 409, 'PAYMENT_NOT_CONFIRMED',
        'A refund cannot be processed because this order has no verified payment.');
      return;
    }

    const currentStatus = request.rows[0].status as string;
    const nextStatus = parsedBody.data.status;
    const allowedTransitions: Record<string, string[]> = {
      pending: ['approved', 'rejected'],
      approved: ['rejected', 'completed'],
      rejected: [],
      completed: [],
    };
    if (!allowedTransitions[currentStatus]?.includes(nextStatus)) {
      await client.query('rollback');
      errorResponse(res, 409, 'INVALID_REFUND_TRANSITION',
        `A refund request cannot move from ${currentStatus} to ${nextStatus}.`);
      return;
    }

    const updated = await client.query(
      `update public.refund_requests
       set status = $1, admin_note = nullif($2, ''), updated_at = now()
       where id = $3
       returning status, admin_note as "adminNote", updated_at as "updatedAt"`,
      [nextStatus, parsedBody.data.adminNote, parsedId.data],
    );
    if (nextStatus === 'completed') {
      await client.query(
        "update public.orders set status = 'refunded' where id = $1",
        [request.rows[0].order_id],
      );
    }
    await client.query('commit');
    res.json({ refundRequest: updated.rows[0] });
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}));

const adminLoginSchema = z.object({
  email: z.string().trim().email().max(160).transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(256),
});

app.get('/api/admin/session', route(async (req, res) => {
  const user = await resolveAdminSession(req);
  res.json({ authenticated: Boolean(user), user });
}));

app.post('/api/admin/session', route(async (req, res) => {
  const parsed = adminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', 'Enter a valid organizer email and password.');
    return;
  }
  const result = await startAdminSession(parsed.data.email, parsed.data.password, res);
  if ('error' in result && result.error === 'not-configured') {
    errorResponse(res, 503, 'ADMIN_AUTH_NOT_CONFIGURED',
      'Set ADMIN_SESSION_SECRET to at least 32 characters in the server .env file.');
    return;
  }
  if ('error' in result) {
    errorResponse(res, 401, 'INVALID_ADMIN_CREDENTIALS', 'Email or password is incorrect.');
    return;
  }
  res.json({ authenticated: true, user: result.user });
}));

app.delete('/api/admin/session', route(async (req, res) => {
  await clearAdminSession(req, res);
  res.json({ authenticated: false });
}));

const organizerInviteSchema = z.object({
  name: z.string().trim().min(2, 'Enter the staff member’s name.').max(81),
  email: z.string().trim().email('Enter a valid email address.').max(160)
    .transform((value) => value.toLowerCase()),
  role: z.enum(['admin', 'staff']),
});
const inviteTokenSchema = z.string().min(32).max(128);
const invitePasswordSchema = z.object({
  token: inviteTokenSchema,
  password: z.string().min(12, 'Use at least 12 characters.').max(128),
});

app.get('/api/admin/users', requireAdminSession, requireAdminRole, route(async (req, res) => {
  if (!req.organizer) {
    errorResponse(res, 401, 'ADMIN_AUTH_REQUIRED', 'Organizer access is required.');
    return;
  }
  const { rows } = await pool.query(
    `select id, name, email, role, status, created_at as "createdAt"
     from public.organizer_users
     order by case status when 'active' then 0 when 'invited' then 1 else 2 end,
       name asc, email asc`,
  );
  res.json({ users: rows, currentUserId: req.organizer.id });
}));

app.post('/api/admin/users/invitations', requireAdminSession, requireAdminRole, route(async (req, res) => {
  if (!req.organizer) {
    errorResponse(res, 401, 'ADMIN_AUTH_REQUIRED', 'Organizer access is required.');
    return;
  }
  const parsed = organizerInviteSchema.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', parsed.error.issues[0]?.message ?? 'Check the invite details.');
    return;
  }
  const siteUrl = resolveSiteUrl(req.get('origin'), process.env.SITE_URL);
  if (!siteUrl) {
    errorResponse(res, 503, 'EMAIL_UNAVAILABLE', 'Set SITE_URL to the public site URL before sending invites.');
    return;
  }

  const token = createOpaqueToken();
  const client = await pool.connect();
  let user: { id: string; name: string; email: string; role: 'admin' | 'staff' } | null = null;
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock($1::bigint)', [ORGANIZER_USERS_LOCK_ID]);
    const existing = await client.query(
      `select id, status from public.organizer_users where email = $1 for update`,
      [parsed.data.email],
    );
    if (existing.rows[0] && existing.rows[0].status !== 'invited') {
      await client.query('rollback');
      errorResponse(res, 409, 'ORGANIZER_EMAIL_EXISTS',
        'An active or deactivated organizer already uses this email address.');
      return;
    }

    const saved = existing.rows[0]
      ? await client.query(
        `update public.organizer_users set name = $1, role = $2, updated_at = now()
         where id = $3 returning id, name, email, role, status, created_at as "createdAt"`,
        [parsed.data.name, parsed.data.role, existing.rows[0].id],
      )
      : await client.query(
        `insert into public.organizer_users (name, email, role)
         values ($1, $2, $3) returning id, name, email, role, status, created_at as "createdAt"`,
        [parsed.data.name, parsed.data.email, parsed.data.role],
      );
    const savedUser = saved.rows[0];
    if (!savedUser) throw new Error('The organizer invite did not return its saved user.');
    user = savedUser;
    await client.query('delete from public.organizer_invites where user_id = $1', [savedUser.id]);
    await client.query(
      `insert into public.organizer_invites (token_hash, user_id, invited_by, expires_at)
       values ($1, $2, $3, now() + interval '72 hours')`,
      [hashOpaqueToken(token), savedUser.id, req.organizer.id],
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }

  const invitedUser = user;
  if (!invitedUser) {
    errorResponse(res, 500, 'ORGANIZER_INVITE_FAILED', 'The organizer invitation could not be saved.');
    return;
  }

  try {
    const inviteUrl = `${siteUrl}/admin/accept-invite?token=${encodeURIComponent(token)}`;
    await sendEmail(
      invitedUser.email,
      'Your Banduru organizer invitation',
      `Hi ${invitedUser.name},\n\nYou have been invited to join the Banduru organizer team as ${invitedUser.role}.\nSet a password using this one-time link within 72 hours:\n\n${inviteUrl}\n\nIf you were not expecting this invitation, you can ignore this email.`,
    );
  } catch (error) {
    if (error instanceof EmailDeliveryError) {
      errorResponse(res, 503, 'EMAIL_UNAVAILABLE', error.message);
      return;
    }
    throw error;
  }
  res.status(202).json({ user: invitedUser });
}));

app.get('/api/admin/invitations/:token', route(async (req, res) => {
  const parsedToken = inviteTokenSchema.safeParse(req.params.token);
  if (!parsedToken.success) {
    errorResponse(res, 400, 'INVALID_INVITATION', 'That organizer invitation is invalid or expired.');
    return;
  }
  const { rows } = await pool.query(
    `select u.name, u.email, u.role
     from public.organizer_invites i
     join public.organizer_users u on u.id = i.user_id
     where i.token_hash = $1 and i.expires_at > now() and u.status = 'invited'`,
    [hashOpaqueToken(parsedToken.data)],
  );
  if (!rows[0]) {
    errorResponse(res, 400, 'INVALID_INVITATION', 'That organizer invitation is invalid or expired.');
    return;
  }
  res.json({ invitation: rows[0] });
}));

app.post('/api/admin/invitations/accept', route(async (req, res) => {
  const parsed = invitePasswordSchema.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', parsed.error.issues[0]?.message ?? 'Check the new password.');
    return;
  }
  const client = await pool.connect();
  let userId: string | null = null;
  try {
    await client.query('begin');
    const invitation = await client.query(
      `select i.user_id as "userId"
       from public.organizer_invites i
       join public.organizer_users u on u.id = i.user_id
       where i.token_hash = $1 and i.expires_at > now() and u.status = 'invited'
       for update of i, u`,
      [hashOpaqueToken(parsed.data.token)],
    );
    userId = invitation.rows[0]?.userId ?? null;
    if (!userId) {
      await client.query('rollback');
      errorResponse(res, 400, 'INVALID_INVITATION', 'That organizer invitation is invalid or expired.');
      return;
    }
    const passwordHash = await hashPassword(parsed.data.password);
    await client.query(
      `update public.organizer_users
       set password_hash = $1, status = 'active', updated_at = now()
       where id = $2`,
      [passwordHash, userId],
    );
    await client.query('delete from public.organizer_invites where user_id = $1', [userId]);
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
  const session = await pool.query(
    'select id, name, email, role from public.organizer_users where id = $1 and status = $2',
    [userId, 'active'],
  );
  const account = session.rows[0];
  if (!account) {
    errorResponse(res, 500, 'INVITATION_ACCEPT_FAILED', 'The organizer account could not be activated.');
    return;
  }
  await createAdminSession(account.id, res);
  res.json({ authenticated: true, user: account });
}));

const organizerUserUpdateSchema = z.object({
  role: z.enum(['admin', 'staff']).optional(),
  status: z.enum(['active', 'deactivated']).optional(),
}).refine((value) => value.role !== undefined || value.status !== undefined);

app.patch('/api/admin/users/:id', requireAdminSession, requireAdminRole, route(async (req, res) => {
  if (!req.organizer) {
    errorResponse(res, 401, 'ADMIN_AUTH_REQUIRED', 'Organizer access is required.');
    return;
  }
  const parsedId = z.string().uuid().safeParse(req.params.id);
  const parsed = organizerUserUpdateSchema.safeParse(req.body);
  if (!parsedId.success || !parsed.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', 'Choose a valid role or account status.');
    return;
  }
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock($1::bigint)', [ORGANIZER_USERS_LOCK_ID]);
    const current = await client.query(
      `select id, name, email, role, status
       from public.organizer_users where id = $1 for update`,
      [parsedId.data],
    );
    const existing = current.rows[0];
    if (!existing) {
      await client.query('rollback');
      errorResponse(res, 404, 'ORGANIZER_NOT_FOUND', 'That organizer account no longer exists.');
      return;
    }

    const nextRole = parsed.data.role ?? existing.role;
    const nextStatus = parsed.data.status ?? existing.status;
    if (existing.status === 'invited' && nextStatus !== 'invited') {
      await client.query('rollback');
      errorResponse(res, 409, 'INVITATION_NOT_ACCEPTED',
        'The pending user must accept their invitation before they can be activated or deactivated.');
      return;
    }
    if (existing.id === req.organizer.id
      && (nextRole !== existing.role || nextStatus !== existing.status)) {
      await client.query('rollback');
      errorResponse(res, 409, 'SELF_UPDATE_NOT_ALLOWED',
        'You cannot change your own organizer role or deactivate your own account.');
      return;
    }
    const removesActiveAdmin = existing.role === 'admin'
      && existing.status === 'active'
      && (nextRole !== 'admin' || nextStatus !== 'active');
    if (removesActiveAdmin) {
      const { rows } = await client.query(
        `select count(*)::int as count
         from public.organizer_users where role = 'admin' and status = 'active'`,
      );
      if (rows[0].count <= 1) {
        await client.query('rollback');
        errorResponse(res, 409, 'LAST_ACTIVE_ADMIN',
          'At least one active administrator must remain. Promote another staff member first.');
        return;
      }
    }

    const updated = await client.query(
      `update public.organizer_users set role = $1, status = $2, updated_at = now()
       where id = $3 returning id, name, email, role, status, created_at as "createdAt"`,
      [nextRole, nextStatus, parsedId.data],
    );
    if (nextStatus !== 'active') {
      await client.query('delete from public.organizer_sessions where user_id = $1', [parsedId.data]);
    }
    await client.query('commit');
    res.json({ user: updated.rows[0] });
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}));

app.get('/api/admin/orders', requireAdminSession, route(async (_req, res) => {
  const { rows } = await pool.query(
    `select
       o.order_number as "orderNumber",
       o.buyer_name as "buyerName",
       o.buyer_email as "buyerEmail",
       o.status,
       o.payment_method as "paymentMethod",
       o.subtotal_cents as "subtotalCents",
       o.fee_cents as "feeCents",
       o.total_cents as "totalCents",
       o.created_at as "createdAt",
       (select count(*)::int from public.tickets t where t.order_id = o.id) as "ticketCount",
       (select json_build_object(
         'id', rr.id,
         'status', rr.status,
         'reason', rr.reason,
         'adminNote', rr.admin_note,
         'requestedAt', rr.requested_at,
         'updatedAt', rr.updated_at
       ) from public.refund_requests rr where rr.order_id = o.id) as "refundRequest",
       coalesce((
         select json_agg(json_build_object(
           'eventTitle', oi.event_title,
           'tierName', oi.tier_name,
           'quantity', oi.quantity
         ) order by oi.event_title, oi.tier_name)
         from public.order_items oi
         where oi.order_id = o.id
       ), '[]'::json) as items
     from public.orders o
     order by o.created_at desc
     limit 100`,
  );
  res.json({ orders: rows });
}));

app.get('/api/countdown', route(async (_req, res) => {
  const { rows } = await pool.query(
    'select countdown_target_at as "targetAt" from public.site_settings where id = 1',
  );
  res.json({ targetAt: rows[0]?.targetAt ?? null });
}));

app.get('/api/events', route(async (_req, res) => {
  const { rows } = await pool.query(
    `select ${eventColumns}
     from public.events e
     left join public.ticket_tiers t on t.event_id = e.id
     where e.status = 'published'
     group by e.id
     order by e.starts_at asc`,
  );
  res.json(rows);
}));

app.get('/api/events/:slug', route(async (req, res) => {
  const { rows } = await pool.query(
    `select ${eventColumns}
     from public.events e
     left join public.ticket_tiers t on t.event_id = e.id
     where e.slug = $1 and e.status = 'published'
     group by e.id`,
    [req.params.slug],
  );
  res.json(rows[0] ?? null);
}));

const productSchema = z.object({
  slug: z.string().trim().min(2, 'Slug is required.').max(100)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes.'),
  name: z.string().trim().min(2, 'Name is required.').max(120),
  category: z.enum(['comics', 'merch', 'accessories']),
  description: z.string().trim().max(4000).default(''),
  priceCents: z.number().int().min(0).max(9_999_999),
  stockQuantity: z.number().int().min(0).max(100_000),
  imageUrls: z.array(productImageUrlSchema).max(MAX_PRODUCT_IMAGES).default([]),
  status: z.enum(['draft', 'published']),
});

app.get('/api/products', route(async (_req, res) => {
  const { rows } = await pool.query(
    `select ${productColumns} from public.products
     where status = 'published'
     order by category, name`,
  );
  res.json(rows);
}));

app.get('/api/products/:slug', route(async (req, res) => {
  const { rows } = await pool.query(
    `select ${productColumns} from public.products
     where slug = $1 and status = 'published'`,
    [req.params.slug],
  );
  res.json(rows[0] ?? null);
}));

app.get('/api/admin/products', requireAdminSession, route(async (_req, res) => {
  const { rows } = await pool.query(
    `select ${productColumns} from public.products order by updated_at desc, name`,
  );
  res.json({ products: rows });
}));

app.post('/api/admin/products', requireAdminSession, parseProductMultipart, route(async (req, res) => {
  const prepared = parseProductSubmission(req, res);
  if (!prepared) return;
  const { product, pendingImages } = prepared;
  await persistPendingProductImages(pendingImages);
  try {
    const { rows } = await pool.query(
      `insert into public.products
       (slug, name, category, description, price_cents, stock_quantity, image_url, image_urls, status)
       values ($1,$2,$3,$4,$5,$6,$7,$8,$9)
       returning ${productColumns}`,
      [
        product.slug, product.name, product.category, product.description, product.priceCents,
        product.stockQuantity, product.imageUrls[0] ?? '', product.imageUrls, product.status,
      ],
    );
    res.status(201).json({ product: rows[0] });
  } catch (error) {
    await removePendingProductImages(pendingImages);
    if ((error as { code?: string }).code === '23505') {
      errorResponse(res, 409, 'PRODUCT_SLUG_TAKEN', 'That slug is already used by another product.', {
        fieldErrors: { slug: 'Already taken.' },
      });
      return;
    }
    throw error;
  }
}));

app.patch('/api/admin/products/:id', requireAdminSession, parseProductMultipart, route(async (req, res) => {
  const parsedId = z.string().uuid().safeParse(req.params.id);
  if (!parsedId.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', 'Choose a valid product to update.');
    return;
  }
  const prepared = parseProductSubmission(req, res);
  if (!prepared) return;
  const { product, pendingImages } = prepared;
  await persistPendingProductImages(pendingImages);
  try {
    const { rows } = await pool.query(
      `update public.products set
       slug=$1, name=$2, category=$3, description=$4, price_cents=$5,
       stock_quantity=$6, image_url=$7, image_urls=$8, status=$9
       where id=$10
       returning ${productColumns}`,
      [
        product.slug, product.name, product.category, product.description, product.priceCents,
        product.stockQuantity, product.imageUrls[0] ?? '', product.imageUrls, product.status, parsedId.data,
      ],
    );
    if (!rows[0]) {
      await removePendingProductImages(pendingImages);
      errorResponse(res, 404, 'PRODUCT_NOT_FOUND', 'That product no longer exists.');
      return;
    }
    res.json({ product: rows[0] });
  } catch (error) {
    await removePendingProductImages(pendingImages);
    if ((error as { code?: string }).code === '23505') {
      errorResponse(res, 409, 'PRODUCT_SLUG_TAKEN', 'That slug is already used by another product.', {
        fieldErrors: { slug: 'Already taken.' },
      });
      return;
    }
    throw error;
  }
}));

app.get('/api/orders/:orderNumber', requireCustomer, route(async (req, res) => {
  if (!req.customer) {
    errorResponse(res, 401, 'CUSTOMER_AUTH_REQUIRED', 'Sign in to view this order.');
    return;
  }
  const { rows } = await pool.query(
    `select public.get_order($1) as receipt,
       o.payment_method as "paymentMethod", o.payment_phone as "paymentPhone", o.status
     from public.orders o where o.order_number = upper($1) and o.user_id = $2`,
    [req.params.orderNumber, req.customer.id],
  );
  const order = rows[0];
  res.json(order ? {
    ...order.receipt,
    status: order.status,
    paymentMethod: order.paymentMethod,
    paymentPhone: order.paymentPhone,
    tickets: order.status === 'paid' ? order.receipt.tickets : [],
  } : null);
}));

const countdownSchema = z.object({
  targetAt: z.string().datetime({ offset: true }).nullable(),
});

app.post('/api/admin/countdown', requireAdminSession, route(async (req, res) => {
  const parsed = countdownSchema.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', 'Choose a valid countdown date and time.', {
      fieldErrors: validationErrors(parsed.error),
    });
    return;
  }
  if (parsed.data.targetAt && Date.parse(parsed.data.targetAt) <= Date.now()) {
    errorResponse(res, 422, 'VALIDATION_FAILED', 'Choose a future date and time.', {
      fieldErrors: { targetAt: 'Choose a future date and time.' },
    });
    return;
  }

  const { rows } = await pool.query(
    `insert into public.site_settings (id, countdown_target_at)
     values (1, $1)
     on conflict (id) do update set countdown_target_at = excluded.countdown_target_at
     returning countdown_target_at as "targetAt"`,
    [parsed.data.targetAt],
  );
  res.json({ targetAt: rows[0]?.targetAt ?? null });
}));

app.post('/api/checkout', route(async (_req, res) => {
  errorResponse(
    res,
    503,
    'PAYMENT_PROVIDER_UNAVAILABLE',
    'Checkout is unavailable until a live payment provider is configured.',
  );
}));

const isoDate = z.string().trim().min(10)
  .refine((value) => !Number.isNaN(Date.parse(value)), 'Use a valid date and time.');
const eventSchema = z.object({
  id: z.string().uuid().optional(),
  title: z.string().trim().min(2, 'Title is required.').max(120),
  slug: z.string().trim().min(2, 'Slug is required.').max(80)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, 'Use lowercase letters, numbers and dashes.'),
  tagline: z.string().trim().max(160).default(''),
  description: z.string().trim().max(4000).default(''),
  venue: z.string().trim().min(2, 'Venue is required.').max(160),
  city: z.string().trim().min(2, 'City is required.').max(80),
  timezone: z.string().trim().min(3).max(60).default('America/New_York'),
  startsAt: isoDate,
  endsAt: isoDate,
  heroImageUrl: z.string().trim().max(500).default(''),
  imageUrls: z.array(z.string().trim().min(1).max(500)).max(8).optional(),
  accent: z.enum(['red', 'blue', 'yellow', 'green', 'purple']),
  status: z.enum(['draft', 'published']),
});
const tierSchema = z.object({
  id: z.string().uuid().optional(),
  eventId: z.string().uuid(),
  name: z.string().trim().min(2, 'Tier name is required.').max(80),
  description: z.string().trim().max(400).default(''),
  priceCents: z.number().int().min(0).max(9_999_999),
  capacity: z.number().int().min(0).max(100_000),
  kind: z.enum(['admission', 'addon']),
  sortOrder: z.number().int().min(0).max(999).default(0),
});
const adminSchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('list') }),
  z.object({ action: z.literal('save-event'), event: eventSchema }),
  z.object({ action: z.literal('delete-event'), eventId: z.string().uuid() }),
  z.object({ action: z.literal('save-tier'), tier: tierSchema }),
  z.object({ action: z.literal('delete-tier'), tierId: z.string().uuid() }),
]);

app.post('/api/admin', requireAdminSession, route(async (req, res) => {
  const parsed = adminSchema.safeParse(req.body);
  if (!parsed.success) {
    errorResponse(res, 422, 'VALIDATION_FAILED', 'Check the highlighted fields.', {
      fieldErrors: validationErrors(parsed.error),
    });
    return;
  }
  const payload = parsed.data;

  if (payload.action === 'list') {
    const [{ rows: events }, { rows: tiers }] = await Promise.all([
      pool.query('select * from public.events order by starts_at asc'),
      pool.query('select * from public.ticket_tiers'),
    ]);
    const tiersByEvent = new Map<string, typeof tiers>();
    for (const tier of tiers) {
      const group = tiersByEvent.get(tier.event_id) ?? [];
      group.push(tier);
      tiersByEvent.set(tier.event_id, group);
    }
    res.json({
      events: events.map((event) => {
        const eventTiers = tiersByEvent.get(event.id) ?? [];
        return {
          id: event.id,
          slug: event.slug,
          title: event.title,
          tagline: event.tagline,
          description: event.description,
          venue: event.venue,
          city: event.city,
          timezone: event.timezone,
          startsAt: event.starts_at,
          endsAt: event.ends_at,
          heroImageUrl: event.hero_image_url,
          imageUrls: event.image_urls ?? (event.hero_image_url ? [event.hero_image_url] : []),
          accent: event.accent,
          status: event.status,
          capacity: eventTiers.reduce((sum, tier) => sum + tier.capacity, 0),
          sold: eventTiers.reduce((sum, tier) => sum + tier.sold, 0),
          grossCents: eventTiers.reduce((sum, tier) => sum + tier.sold * tier.price_cents, 0),
          tiers: eventTiers
            .sort((a, b) => a.sort_order - b.sort_order || a.name.localeCompare(b.name))
            .map((tier) => ({
              id: tier.id,
              eventId: tier.event_id,
              name: tier.name,
              description: tier.description,
              priceCents: tier.price_cents,
              capacity: tier.capacity,
              sold: tier.sold,
              kind: tier.kind,
              sortOrder: tier.sort_order,
            })),
        };
      }),
    });
    return;
  }

  if (payload.action === 'save-event') {
    const event = payload.event;
    if (Date.parse(event.endsAt) <= Date.parse(event.startsAt)) {
      errorResponse(res, 422, 'VALIDATION_FAILED', 'The end date must be after the start date.', {
        fieldErrors: { endsAt: 'Must be after the start.' },
      });
      return;
    }
    const imageUrls = [...new Set(
      (event.imageUrls?.length ? event.imageUrls : [event.heroImageUrl])
        .map((url) => url.trim())
        .filter(Boolean),
    )];
    const heroImageUrl = imageUrls[0] ?? '';
    const values = [
      event.title, event.slug, event.tagline, event.description, event.venue, event.city,
      event.timezone, new Date(event.startsAt).toISOString(), new Date(event.endsAt).toISOString(),
      heroImageUrl, imageUrls, event.accent, event.status,
    ];
    try {
      const result = event.id
        ? await pool.query(
          `update public.events set title=$1, slug=$2, tagline=$3, description=$4,
           venue=$5, city=$6, timezone=$7, starts_at=$8, ends_at=$9,
           hero_image_url=$10, image_urls=$11, accent=$12, status=$13 where id=$14 returning id`,
          [...values, event.id],
        )
        : await pool.query(
          `insert into public.events
           (title, slug, tagline, description, venue, city, timezone, starts_at,
            ends_at, hero_image_url, image_urls, accent, status)
           values ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13) returning id`,
          values,
        );
      if (!result.rowCount) {
        errorResponse(res, 404, 'EVENT_NOT_FOUND', 'That event no longer exists.');
        return;
      }
      res.json({ eventId: result.rows[0].id });
    } catch (error) {
      if ((error as { code?: string }).code === '23505') {
        errorResponse(res, 409, 'SLUG_TAKEN', 'That slug is already used by another event.', {
          fieldErrors: { slug: 'Already taken.' },
        });
        return;
      }
      throw error;
    }
    return;
  }

  if (payload.action === 'delete-event') {
    const { rows: sales } = await pool.query(
      'select coalesce(sum(sold), 0)::int as sold from public.ticket_tiers where event_id=$1',
      [payload.eventId],
    );
    if (sales[0].sold > 0) {
      errorResponse(res, 409, 'EVENT_HAS_SALES',
        `This event has ${sales[0].sold} tickets sold and cannot be deleted.`);
      return;
    }
    const result = await pool.query('delete from public.events where id=$1', [payload.eventId]);
    if (!result.rowCount) {
      errorResponse(res, 404, 'EVENT_NOT_FOUND', 'That event no longer exists.');
      return;
    }
    res.json({ deleted: true });
    return;
  }

  if (payload.action === 'save-tier') {
    const tier = payload.tier;
    const values = [
      tier.eventId, tier.name, tier.description, tier.priceCents,
      tier.capacity, tier.kind, tier.sortOrder,
    ];
    if (!tier.id) {
      const { rows } = await pool.query(
        `insert into public.ticket_tiers
         (event_id, name, description, price_cents, capacity, kind, sort_order)
         values ($1,$2,$3,$4,$5,$6,$7) returning id`,
        values,
      );
      res.json({ tierId: rows[0].id });
      return;
    }

    const client = await pool.connect();
    try {
      await client.query('begin');
      const existing = await client.query(
        'select sold from public.ticket_tiers where id=$1 for update',
        [tier.id],
      );
      if (!existing.rowCount) {
        await client.query('rollback');
        errorResponse(res, 404, 'TIER_NOT_FOUND', 'That tier no longer exists.');
        return;
      }
      if (tier.capacity < existing.rows[0].sold) {
        await client.query('rollback');
        errorResponse(res, 409, 'CAPACITY_BELOW_SOLD',
          `${existing.rows[0].sold} tickets are already sold — capacity cannot go below ${existing.rows[0].sold}.`,
          { minimumCapacity: existing.rows[0].sold });
        return;
      }
      const { rows } = await client.query(
        `update public.ticket_tiers set event_id=$1, name=$2, description=$3,
         price_cents=$4, capacity=$5, kind=$6, sort_order=$7 where id=$8 returning id`,
        [...values, tier.id],
      );
      await client.query('commit');
      res.json({ tierId: rows[0].id });
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('begin');
    const existing = await client.query(
      'select sold from public.ticket_tiers where id=$1 for update',
      [payload.tierId],
    );
    if (!existing.rowCount) {
      await client.query('rollback');
      errorResponse(res, 404, 'TIER_NOT_FOUND', 'That tier no longer exists.');
      return;
    }
    if (existing.rows[0].sold > 0) {
      await client.query('rollback');
      errorResponse(res, 409, 'TIER_HAS_SALES',
        `${existing.rows[0].sold} tickets are already sold on this tier, so it cannot be deleted.`);
      return;
    }
    await client.query('delete from public.ticket_tiers where id=$1', [payload.tierId]);
    await client.query('commit');
    res.json({ deleted: true });
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}));

const ORDER_NUMBER = /^BND-[A-Z0-9]{6,12}$/;
const RESEND_COOLDOWN_MS = 60_000;

app.post('/api/ticket-email', requireCustomer, route(async (req, res) => {
  if (!req.customer) {
    errorResponse(res, 401, 'CUSTOMER_AUTH_REQUIRED', 'Sign in to email your tickets.');
    return;
  }
  const payload = req.body as { action?: unknown; orderNumber?: unknown };
  if (payload.action !== 'preview' && payload.action !== 'send') {
    errorResponse(res, 400, 'ACTION_NOT_ALLOWED', 'Unknown action.');
    return;
  }
  const orderNumber = typeof payload.orderNumber === 'string'
    ? payload.orderNumber.trim().toUpperCase()
    : '';
  if (!ORDER_NUMBER.test(orderNumber)) {
    errorResponse(res, 400, 'INVALID_ORDER_NUMBER', 'That order number is not valid.');
    return;
  }

  const { rows: orderRows } = await pool.query(
    `select id, order_number, buyer_name, buyer_email, total_cents, created_at, confirmation_sent_at, status
     from public.orders where order_number=$1 and user_id=$2`,
    [orderNumber, req.customer.id],
  );
  const orderRow = orderRows[0];
  if (!orderRow) {
    errorResponse(res, 404, 'ORDER_NOT_FOUND', 'That order is not in our records.');
    return;
  }
  if (orderRow.status !== 'paid') {
    errorResponse(res, 409, 'PAYMENT_NOT_CONFIRMED',
      'Tickets cannot be emailed because this order has no verified payment.');
    return;
  }
  const [{ rows: items }, { rows: tickets }] = await Promise.all([
    pool.query(
      `select id, tier_name, event_title, unit_price_cents, quantity, event_id
       from public.order_items where order_id=$1`,
      [orderRow.id],
    ),
    pool.query(
      `select code, attendee_name, order_item_id, event_id
       from public.tickets where order_id=$1`,
      [orderRow.id],
    ),
  ]);
  const eventIds = [...new Set(items.map((item) => item.event_id))];
  const { rows: events } = eventIds.length
    ? await pool.query(
      'select id, venue, city, timezone, starts_at from public.events where id=any($1::uuid[])',
      [eventIds],
    )
    : { rows: [] };
  const eventById = new Map(events.map((event) => [event.id, event]));
  const itemById = new Map(items.map((item) => [item.id, item]));
  const emailOrder: EmailOrder = {
    orderNumber: orderRow.order_number,
    buyerName: orderRow.buyer_name,
    buyerEmail: orderRow.buyer_email,
    totalCents: orderRow.total_cents,
    createdAt: orderRow.created_at,
    items: items.map((item) => ({
      tierName: item.tier_name,
      eventTitle: item.event_title,
      quantity: item.quantity,
      unitPriceCents: item.unit_price_cents,
    })),
    tickets: tickets.map((ticket) => {
      const item = itemById.get(ticket.order_item_id);
      const event = eventById.get(ticket.event_id);
      return {
        code: ticket.code,
        tierName: item?.tier_name ?? 'Ticket',
        eventTitle: item?.event_title ?? 'Banduru event',
        attendeeName: ticket.attendee_name,
        eventStartsAt: event?.starts_at ?? null,
        venue: event?.venue ?? null,
        city: event?.city ?? null,
        timezone: event?.timezone ?? null,
      };
    }),
  };
  const email = buildTicketEmail(
    emailOrder,
    resolveSiteUrl(req.get('origin'), process.env.SITE_URL),
  );
  if (payload.action === 'preview') {
    res.json({ to: email.to, subject: email.subject, body: email.body });
    return;
  }

  if (orderRow.confirmation_sent_at
    && Date.now() - new Date(orderRow.confirmation_sent_at).getTime() < RESEND_COOLDOWN_MS) {
    errorResponse(res, 429, 'RATE_LIMITED', 'A confirmation was just sent. Wait a minute before resending.');
    return;
  }

  try {
    await sendEmail(email.to, email.subject, email.body);
  } catch (error) {
    if (error instanceof EmailDeliveryError) {
      errorResponse(res, 503, 'EMAIL_UNAVAILABLE', error.message);
      return;
    }
    throw error;
  }
  await pool.query(
    'update public.orders set confirmation_sent_at=now() where id=$1',
    [orderRow.id],
  );
  res.json({ sent: true, to: email.to });
}));

app.use((_req, res) => {
  errorResponse(res, 404, 'NOT_FOUND', 'That API route does not exist.');
});

app.use((error: unknown, _req: Request, res: Response, _next: NextFunction) => {
  if (error instanceof SyntaxError && 'body' in error) {
    errorResponse(res, 400, 'INVALID_JSON', 'Request body must be valid JSON.');
    return;
  }
  console.error('API request failed:', error);
  errorResponse(res, 500, 'INTERNAL_ERROR', 'The request could not be completed.');
});

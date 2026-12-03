import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import { EmailDeliveryError, sendEmail } from './email.js';
import {
  createOpaqueToken,
  endCustomerSession,
  hashOpaqueToken,
  hashPassword,
  requireCustomer,
  startCustomerSession,
  verifyPassword,
} from './customer-auth.js';
import { pool } from './db.js';
import { resolveSiteUrl } from './ticket-email.js';

export const accountRouter = Router();
export const accountDataRouter = Router();

function sendError(res: Response, status: number, error: string, message: string) {
  res.status(status).json({ error, message });
}

function validSiteUrl(req: Request) {
  return resolveSiteUrl(req.get('origin'), process.env.SITE_URL);
}

async function createEmailToken(accountId: string, purpose: 'verify_email' | 'reset_password') {
  const token = createOpaqueToken();
  const hours = purpose === 'verify_email' ? 24 : 1;
  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query(
      'delete from public.account_tokens where account_id = $1 and purpose = $2',
      [accountId, purpose],
    );
    await client.query(
      `insert into public.account_tokens (token_hash, account_id, purpose, expires_at)
       values ($1, $2, $3, now() + ($4 * interval '1 hour'))`,
      [hashOpaqueToken(token), accountId, purpose, hours],
    );
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
  return token;
}

async function sendAccountLink(
  req: Request,
  email: string,
  name: string,
  token: string,
  kind: 'verify' | 'reset',
  returnTo = '/account',
) {
  const siteUrl = validSiteUrl(req);
  if (!siteUrl) {
    throw new EmailDeliveryError('Set SITE_URL to the public site URL before sending account emails.');
  }
  const path = kind === 'verify' ? '/verify-email' : '/reset-password';
  const action = kind === 'verify' ? 'verify your Banduru account' : 'reset your Banduru password';
  const link = `${siteUrl}${path}?token=${encodeURIComponent(token)}&returnTo=${encodeURIComponent(returnTo)}`;
  await sendEmail(
    email,
    kind === 'verify' ? 'Verify your Banduru account' : 'Reset your Banduru password',
    `Hi ${name},\n\nUse the link below to ${action}. It expires in ${kind === 'verify' ? '24 hours' : '1 hour'}:\n\n${link}\n\nIf you did not request this, you can ignore this email.\n\n— Banduru`,
  );
}

const signupSchema = z.object({
  name: z.string().trim().min(2, 'Enter your name.').max(81),
  email: z.string().trim().email('Enter a valid email address.').max(160).transform((value) => value.toLowerCase()),
  password: z.string().min(12, 'Use at least 12 characters.').max(128),
  returnTo: z.string().max(512).optional()
    .refine((value) => !value || (value.startsWith('/') && !value.startsWith('//'))),
});

const emailSchema = z.object({
  email: z.string().trim().email('Enter a valid email address.').max(160).transform((value) => value.toLowerCase()),
});

const tokenSchema = z.object({
  token: z.string().min(32).max(128),
});

const passwordResetSchema = tokenSchema.extend({
  password: z.string().min(12, 'Use at least 12 characters.').max(128),
});
const PASSWORD_HASH_LENGTH = 128;

accountRouter.post('/signup', async (req, res, next) => {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 422, 'VALIDATION_FAILED', parsed.error.issues[0]?.message ?? 'Check your details.');
      return;
    }

    const client = await pool.connect();
    let account: { id: string; name: string; email: string } | null = null;
    try {
      await client.query('begin');
      const existing = await client.query(
        'select id, name, email, email_verified_at from public.customer_accounts where email = $1 for update',
        [parsed.data.email],
      );
      if (!existing.rows[0]) {
        const passwordHash = await hashPassword(parsed.data.password);
        const created = await client.query(
          `insert into public.customer_accounts (name, email, password_hash)
           values ($1, $2, $3)
           returning id, name, email`,
          [parsed.data.name, parsed.data.email, passwordHash],
        );
        account = created.rows[0];
      } else if (!existing.rows[0].email_verified_at) {
        const passwordHash = await hashPassword(parsed.data.password);
        const updated = await client.query(
          `update public.customer_accounts set name = $1, password_hash = $2
           where id = $3 returning id, name, email`,
          [parsed.data.name, passwordHash, existing.rows[0].id],
        );
        account = updated.rows[0];
      }
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }

    if (account) {
      const token = await createEmailToken(account.id, 'verify_email');
      await sendAccountLink(req, account.email, account.name, token, 'verify', parsed.data.returnTo);
    }
    res.status(202).json({
      message: 'If this address can be registered, a verification link has been sent. Check your inbox or sign in if you already have an account.',
    });
  } catch (error) {
    if (error instanceof EmailDeliveryError) {
      sendError(res, 503, 'ACCOUNT_EMAIL_UNAVAILABLE', error.message);
      return;
    }
    next(error);
  }
});

accountRouter.post('/verify-email', async (req, res, next) => {
  try {
    const parsed = tokenSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 400, 'INVALID_VERIFICATION_LINK', 'That verification link is invalid or expired.');
      return;
    }
    const client = await pool.connect();
    let account: { id: string; name: string; email: string } | null = null;
    try {
      await client.query('begin');
      const token = await client.query(
        `select a.id, a.name, a.email
         from public.account_tokens t
         join public.customer_accounts a on a.id = t.account_id
         where t.token_hash = $1 and t.purpose = 'verify_email' and t.expires_at > now()
         for update of t`,
        [hashOpaqueToken(parsed.data.token)],
      );
      account = token.rows[0] ?? null;
      if (!account) {
        await client.query('rollback');
        sendError(res, 400, 'INVALID_VERIFICATION_LINK', 'That verification link is invalid or expired.');
        return;
      }
      await client.query(
        'update public.customer_accounts set email_verified_at = coalesce(email_verified_at, now()) where id = $1',
        [account.id],
      );
      await client.query(
        `update public.orders set user_id = $1
         where user_id is null and lower(buyer_email) = lower($2)`,
        [account.id, account.email],
      );
      await client.query(
        "delete from public.account_tokens where account_id = $1 and purpose = 'verify_email'",
        [account.id],
      );
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
    await startCustomerSession(account.id, res);
    res.json({ authenticated: true, account });
  } catch (error) {
    next(error);
  }
});

accountRouter.post('/resend-verification', async (req, res, next) => {
  try {
    const parsed = emailSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 422, 'VALIDATION_FAILED', 'Enter a valid email address.');
      return;
    }
    const { rows } = await pool.query(
      `select id, name, email from public.customer_accounts
       where email = $1 and email_verified_at is null`,
      [parsed.data.email],
    );
    if (rows[0]) {
      const token = await createEmailToken(rows[0].id, 'verify_email');
      await sendAccountLink(req, rows[0].email, rows[0].name, token, 'verify');
    }
    res.status(202).json({
      message: 'If an unverified account exists for this address, a new verification link has been sent.',
    });
  } catch (error) {
    if (error instanceof EmailDeliveryError) {
      sendError(res, 503, 'ACCOUNT_EMAIL_UNAVAILABLE', error.message);
      return;
    }
    next(error);
  }
});

const loginSchema = z.object({
  email: emailSchema.shape.email,
  password: z.string().min(1).max(128),
});
const DUMMY_PASSWORD_HASH = `scrypt$16384$${'0'.repeat(32)}$${'0'.repeat(PASSWORD_HASH_LENGTH)}`;

accountRouter.post('/login', async (req, res, next) => {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 422, 'VALIDATION_FAILED', 'Enter your email and password.');
      return;
    }
    const { rows } = await pool.query(
      `select id, name, email, password_hash, email_verified_at
       from public.customer_accounts where email = $1`,
      [parsed.data.email],
    );
    const account = rows[0];
    const passwordMatches = await verifyPassword(
      parsed.data.password,
      account?.password_hash ?? DUMMY_PASSWORD_HASH,
    );
    if (!account || !passwordMatches) {
      sendError(res, 401, 'INVALID_CREDENTIALS', 'Email or password is incorrect.');
      return;
    }
    if (!account.email_verified_at) {
      sendError(res, 403, 'EMAIL_NOT_VERIFIED', 'Verify your email address before signing in.');
      return;
    }
    await startCustomerSession(account.id, res);
    res.json({ account: { id: account.id, name: account.name, email: account.email } });
  } catch (error) {
    next(error);
  }
});

accountRouter.get('/me', requireCustomer, (req, res) => {
  if (!req.customer) {
    sendError(res, 401, 'CUSTOMER_AUTH_REQUIRED', 'Sign in to view your account.');
    return;
  }
  res.json({ account: req.customer });
});

accountRouter.post('/logout', async (req, res, next) => {
  try {
    await endCustomerSession(req, res);
    res.json({ authenticated: false });
  } catch (error) {
    next(error);
  }
});

accountRouter.post('/forgot-password', async (req, res, next) => {
  try {
    const parsed = emailSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 422, 'VALIDATION_FAILED', 'Enter a valid email address.');
      return;
    }
    const { rows } = await pool.query(
      `select id, name, email from public.customer_accounts
       where email = $1 and email_verified_at is not null`,
      [parsed.data.email],
    );
    if (rows[0]) {
      const token = await createEmailToken(rows[0].id, 'reset_password');
      try {
        await sendAccountLink(req, rows[0].email, rows[0].name, token, 'reset');
      } catch (error) {
        console.error('Password reset email could not be sent:', error);
      }
    }
    res.status(202).json({
      message: 'If a verified account exists for this address, a password reset link has been sent.',
    });
  } catch (error) {
    next(error);
  }
});

accountRouter.post('/reset-password', async (req, res, next) => {
  try {
    const parsed = passwordResetSchema.safeParse(req.body);
    if (!parsed.success) {
      sendError(res, 422, 'VALIDATION_FAILED', parsed.error.issues[0]?.message ?? 'Check your new password.');
      return;
    }
    const passwordHash = await hashPassword(parsed.data.password);
    const client = await pool.connect();
    let accountId: string | null = null;
    try {
      await client.query('begin');
      const token = await client.query(
        `select account_id from public.account_tokens
         where token_hash = $1 and purpose = 'reset_password' and expires_at > now()
         for update`,
        [hashOpaqueToken(parsed.data.token)],
      );
      accountId = token.rows[0]?.account_id ?? null;
      if (!accountId) {
        await client.query('rollback');
        sendError(res, 400, 'INVALID_RESET_LINK', 'That password reset link is invalid or expired.');
        return;
      }
      await client.query(
        'update public.customer_accounts set password_hash = $1 where id = $2',
        [passwordHash, accountId],
      );
      await client.query('delete from public.customer_sessions where account_id = $1', [accountId]);
      await client.query('delete from public.account_tokens where account_id = $1', [accountId]);
      await client.query('commit');
    } catch (error) {
      await client.query('rollback');
      throw error;
    } finally {
      client.release();
    }
    await startCustomerSession(accountId, res);
    res.json({ authenticated: true });
  } catch (error) {
    next(error);
  }
});

accountDataRouter.get('/orders', requireCustomer, async (req, res, next) => {
  try {
    if (!req.customer) {
      sendError(res, 401, 'CUSTOMER_AUTH_REQUIRED', 'Sign in to view your orders.');
      return;
    }
    const { rows } = await pool.query(
      `select
         o.order_number as "orderNumber",
         o.status,
         o.payment_method as "paymentMethod",
         o.subtotal_cents as "subtotalCents",
         o.fee_cents as "feeCents",
         o.total_cents as "totalCents",
         o.created_at as "createdAt",
         (select count(*)::int from public.tickets t where t.order_id = o.id) as "ticketCount",
         coalesce((
           select json_agg(json_build_object(
             'eventTitle', oi.event_title,
             'tierName', oi.tier_name,
             'quantity', oi.quantity
           ) order by oi.event_title, oi.tier_name)
           from public.order_items oi where oi.order_id = o.id
         ), '[]'::json) as items,
         (select json_build_object(
           'status', rr.status,
           'reason', rr.reason,
           'adminNote', rr.admin_note,
           'requestedAt', rr.requested_at,
           'updatedAt', rr.updated_at
         ) from public.refund_requests rr where rr.order_id = o.id) as "refundRequest"
       from public.orders o
       where o.user_id = $1
       order by o.created_at desc`,
      [req.customer.id],
    );
    res.json({ orders: rows });
  } catch (error) {
    next(error);
  }
});

const refundRequestSchema = z.object({
  reason: z.string().trim().min(10, 'Explain why you are requesting a refund (at least 10 characters).')
    .max(1000, 'Keep the reason under 1000 characters.'),
});

accountDataRouter.post('/orders/:orderNumber/refund', requireCustomer, async (req, res, next) => {
  const parsed = refundRequestSchema.safeParse(req.body);
  if (!parsed.success) {
    sendError(res, 422, 'VALIDATION_FAILED', parsed.error.issues[0]?.message ?? 'Check the request details.');
    return;
  }
  const rawOrderNumber = req.params.orderNumber;
  if (typeof rawOrderNumber !== 'string') {
    sendError(res, 400, 'INVALID_ORDER_NUMBER', 'That order number is not valid.');
    return;
  }
  const orderNumber = rawOrderNumber.trim().toUpperCase();
  if (!/^BND-[A-Z0-9]{6,12}$/.test(orderNumber)) {
    sendError(res, 400, 'INVALID_ORDER_NUMBER', 'That order number is not valid.');
    return;
  }
  if (!req.customer) {
    sendError(res, 401, 'CUSTOMER_AUTH_REQUIRED', 'Sign in to request a refund.');
    return;
  }

  const client = await pool.connect();
  try {
    await client.query('begin');
    const order = await client.query(
      `select id, status from public.orders
       where order_number = $1 and user_id = $2 for update`,
      [orderNumber, req.customer.id],
    );
    if (!order.rows[0]) {
      await client.query('rollback');
      sendError(res, 404, 'ORDER_NOT_FOUND', 'That order was not found in your account.');
      return;
    }
    if (order.rows[0].status !== 'paid') {
      await client.query('rollback');
      sendError(res, 409, 'ORDER_NOT_REFUNDABLE', 'Only paid orders can have a refund request.');
      return;
    }
    const existing = await client.query(
      'select 1 from public.refund_requests where order_id = $1',
      [order.rows[0].id],
    );
    if (existing.rowCount) {
      await client.query('rollback');
      sendError(res, 409, 'REFUND_ALREADY_REQUESTED', 'A refund request already exists for this order.');
      return;
    }
    const created = await client.query(
      `insert into public.refund_requests (order_id, account_id, reason)
       values ($1, $2, $3)
       returning status, requested_at as "requestedAt"`,
      [order.rows[0].id, req.customer.id, parsed.data.reason],
    );
    await client.query('commit');
    res.status(201).json({ refundRequest: created.rows[0] });
  } catch (error) {
    await client.query('rollback');
    next(error);
  } finally {
    client.release();
  }
});

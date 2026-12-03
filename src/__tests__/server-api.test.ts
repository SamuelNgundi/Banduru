// @vitest-environment node
import { unlink } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

const { query, connect, sendEmail } = vi.hoisted(() => ({
  query: vi.fn(),
  connect: vi.fn(),
  sendEmail: vi.fn(),
}));

vi.mock('../../server/db.js', () => ({
  pool: { query, connect },
}));

vi.mock('../../server/email.js', () => ({
  EmailDeliveryError: class EmailDeliveryError extends Error {},
  sendEmail,
}));

import { app } from '../../server/app.js';
import { hashPassword } from '../../server/customer-auth.js';

describe('PostgreSQL REST API', () => {
  const organizer = {
    id: '729726eb-9a7e-435b-a541-0d5774b7879f',
    name: 'Banduru Owner',
    email: 'owner@example.com',
    role: 'admin',
  };
  let organizerPasswordHash: string;
  let server: ReturnType<typeof app.listen>;
  let baseUrl: string;
  let adminCookie: string;

  beforeAll(async () => {
    organizerPasswordHash = await hashPassword('test-organizer-password');
  });

  beforeEach(async () => {
    vi.stubEnv('ADMIN_SESSION_SECRET', 'a-test-secret-long-enough-for-session-signing');
    vi.stubEnv('ADMIN_BOOTSTRAP_EMAIL', organizer.email);
    vi.stubEnv('ADMIN_PASSWORD', 'test-organizer-password');
    query.mockReset();
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('from public.organizer_users where email = $1')) {
        return { rows: [{ ...organizer, status: 'active', passwordHash: organizerPasswordHash }] };
      }
      if (sql.includes('from public.organizer_sessions s')) return { rows: [organizer] };
      return { rows: [] };
    });
    connect.mockReset();
    sendEmail.mockReset();
    server = app.listen(0);
    await new Promise<void>((resolve) => server.once('listening', resolve));
    const address = server.address();
    if (!address || typeof address === 'string') throw new Error('Expected a TCP server address.');
    baseUrl = `http://127.0.0.1:${address.port}`;
    const login = await fetch(`${baseUrl}/api/admin/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: organizer.email, password: 'test-organizer-password' }),
    });
    const cookie = login.headers.get('set-cookie');
    if (!cookie) throw new Error('Expected the admin login to set a session cookie.');
    adminCookie = cookie.split(';', 1)[0];
    query.mockClear();
  });

  afterEach(async () => {
    await new Promise<void>((resolve, reject) => {
      server.close((error) => error ? reject(error) : resolve());
      server.closeAllConnections();
    });
    vi.unstubAllEnvs();
  });

  it('returns published events from the event endpoint', async () => {
    const event = { id: 'event-1', slug: 'comic-weekend', ticket_tiers: [] };
    query.mockResolvedValueOnce({ rows: [event] });

    const response = await fetch(`${baseUrl}/api/events`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([event]);
    expect(query).toHaveBeenCalledWith(expect.stringContaining("where e.status = 'published'"));
    expect(query).toHaveBeenCalledWith(expect.stringContaining('e.image_urls'));
  });

  it('saves convention image URLs and keeps the first image as the cover', async () => {
    const eventId = 'c41b9829-5618-4de5-8e17-d95d62a5a409';
    const imageUrls = [
      'https://cdn.example.com/convention-cover.jpg',
      'https://cdn.example.com/convention-floor.jpg',
    ];
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('update public.events')) return { rows: [{ id: eventId }], rowCount: 1 };
      if (sql.includes('from public.organizer_sessions s')) return { rows: [organizer] };
      return { rows: [] };
    });

    const response = await fetch(`${baseUrl}/api/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        action: 'save-event',
        event: {
          id: eventId,
          title: 'Comic Weekend',
          slug: 'comic-weekend',
          tagline: 'A weekend of comics.',
          description: 'Meet artists and creators.',
          venue: 'Expo Centre',
          city: 'Toronto',
          timezone: 'America/Toronto',
          startsAt: '2026-12-10T10:00:00.000Z',
          endsAt: '2026-12-11T10:00:00.000Z',
          heroImageUrl: imageUrls[0],
          imageUrls,
          accent: 'red',
          status: 'published',
        },
      }),
    });

    expect(response.status).toBe(200);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('hero_image_url=$10, image_urls=$11'),
      expect.arrayContaining([imageUrls[0], imageUrls]),
    );
  });

  it('returns only published products from the public catalogue', async () => {
    const product = {
      id: 'product-1',
      slug: 'space-opera-1',
      name: 'Space Opera #1',
      category: 'comics',
      description: 'First issue.',
      priceCents: 1200,
      stockQuantity: 8,
      imageUrls: [],
      status: 'published',
    };
    query.mockResolvedValueOnce({ rows: [product] });

    const response = await fetch(`${baseUrl}/api/products`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual([product]);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("where status = 'published'"),
    );
  });

  it('looks up a published product by its slug', async () => {
    const product = {
      id: 'product-1',
      slug: 'space-opera-1',
      name: 'Space Opera #1',
      category: 'comics',
      description: 'First issue.',
      priceCents: 1200,
      stockQuantity: 8,
      imageUrls: [],
      status: 'published',
    };
    query.mockResolvedValueOnce({ rows: [product] });

    const response = await fetch(`${baseUrl}/api/products/space-opera-1`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual(product);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining("where slug = $1 and status = 'published'"),
      ['space-opera-1'],
    );
  });

  it('requires an authenticated organizer to list or create products', async () => {
    const [listResponse, createResponse] = await Promise.all([
      fetch(`${baseUrl}/api/admin/products`),
      fetch(`${baseUrl}/api/admin/products`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      }),
    ]);

    expect(listResponse.status).toBe(401);
    expect(createResponse.status).toBe(401);
    expect(await listResponse.json()).toMatchObject({ error: 'ADMIN_AUTH_REQUIRED' });
    expect(await createResponse.json()).toMatchObject({ error: 'ADMIN_AUTH_REQUIRED' });
    expect(query).not.toHaveBeenCalled();
  });

  it('creates a product with validated inventory and publication status', async () => {
    const product = {
      id: 'product-1',
      slug: 'space-opera-1',
      name: 'Space Opera #1',
      category: 'comics',
      description: 'First issue.',
      priceCents: 1200,
      stockQuantity: 8,
      imageUrls: ['https://cdn.example.com/space-opera-cover.jpg', 'https://cdn.example.com/space-opera-back.jpg'],
      status: 'published',
    };
    query.mockResolvedValueOnce({ rows: [organizer] });
    query.mockResolvedValueOnce({ rows: [product] });

    const response = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        slug: product.slug,
        name: product.name,
        category: product.category,
        description: product.description,
        priceCents: product.priceCents,
        stockQuantity: product.stockQuantity,
        imageUrls: product.imageUrls,
        status: product.status,
      }),
    });

    expect(response.status).toBe(201);
    expect(await response.json()).toEqual({ product });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('insert into public.products'),
      [product.slug, product.name, product.category, product.description, product.priceCents,
        product.stockQuantity, product.imageUrls[0], product.imageUrls, product.status],
    );
  });

  it('accepts a mixture of image links and verified uploaded image files', async () => {
    const imageBytes = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+/yL8AAAAASUVORK5CYII=',
      'base64',
    );
    const formData = new FormData();
    formData.append('product', JSON.stringify({
      slug: 'space-opera-gallery',
      name: 'Space Opera Gallery',
      category: 'comics',
      description: 'A gallery product.',
      priceCents: 1200,
      stockQuantity: 8,
      status: 'published',
    }));
    formData.append('imageManifest', JSON.stringify([
      { type: 'url', url: 'https://cdn.example.com/cover.jpg' },
      { type: 'upload' },
    ]));
    formData.append('images', new Blob([imageBytes], { type: 'image/png' }), 'cover.png');

    query.mockResolvedValueOnce({ rows: [organizer] });
    query.mockImplementationOnce(async (_sql: string, values: unknown[]) => ({
      rows: [{
        id: 'product-1',
        slug: 'space-opera-gallery',
        name: 'Space Opera Gallery',
        category: 'comics',
        description: 'A gallery product.',
        priceCents: 1200,
        stockQuantity: 8,
        imageUrls: values[7],
        status: 'published',
      }],
    }));

    let uploadedFilePath: string | null = null;
    try {
      const response = await fetch(`${baseUrl}/api/admin/products`, {
        method: 'POST',
        headers: { Cookie: adminCookie },
        body: formData,
      });
      const payload = await response.json() as {
        product?: { imageUrls?: string[] };
      };
      const uploadedUrl = payload.product?.imageUrls?.[1];
      if (uploadedUrl) {
        const filename = uploadedUrl.split('/').pop();
        if (filename) {
          uploadedFilePath = join(
            fileURLToPath(new URL('../../uploads/products/', import.meta.url)),
            filename,
          );
        }
      }

      expect(response.status).toBe(201);
      expect(payload.product?.imageUrls).toHaveLength(2);
      expect(payload.product?.imageUrls?.[0]).toBe('https://cdn.example.com/cover.jpg');
      expect(payload.product?.imageUrls?.[1]).toMatch(/^\/uploads\/products\/[a-f0-9-]+\.png$/);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('insert into public.products'),
        [
          'space-opera-gallery',
          'Space Opera Gallery',
          'comics',
          'A gallery product.',
          1200,
          8,
          'https://cdn.example.com/cover.jpg',
          payload.product?.imageUrls,
          'published',
        ],
      );
    } finally {
      if (uploadedFilePath) await unlink(uploadedFilePath);
    }
  });

  it('rejects uploaded files whose contents do not match an allowed image type', async () => {
    const formData = new FormData();
    formData.append('product', JSON.stringify({
      slug: 'fake-image',
      name: 'Fake Image',
      category: 'comics',
      priceCents: 1200,
      stockQuantity: 1,
      status: 'draft',
    }));
    formData.append('imageManifest', JSON.stringify([{ type: 'upload' }]));
    formData.append('images', new Blob(['not an image'], { type: 'image/png' }), 'fake.png');

    const response = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: { Cookie: adminCookie },
      body: formData,
    });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({ error: 'PRODUCT_IMAGE_TYPE_INVALID' });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('lists draft products in the authenticated organizer catalogue', async () => {
    const products = [{
      id: 'product-1',
      slug: 'space-opera-1',
      name: 'Space Opera #1',
      category: 'comics',
      description: 'First issue.',
      priceCents: 1200,
      stockQuantity: 8,
      imageUrls: [],
      status: 'draft',
    }];
    query.mockResolvedValueOnce({ rows: [organizer] });
    query.mockResolvedValueOnce({ rows: products });

    const response = await fetch(`${baseUrl}/api/admin/products`, {
      headers: { Cookie: adminCookie },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ products });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('from public.products order by updated_at desc'),
    );
  });

  it('updates an existing product through the organizer API', async () => {
    const product = {
      id: '729726eb-9a7e-435b-a541-0d5774b7879f',
      slug: 'space-opera-1-special',
      name: 'Space Opera #1 Special',
      category: 'comics',
      description: 'Special edition.',
      priceCents: 1500,
      stockQuantity: 12,
      imageUrls: ['https://cdn.example.com/space-opera-cover.jpg'],
      status: 'published',
    };
    query.mockResolvedValueOnce({ rows: [organizer] });
    query.mockResolvedValueOnce({ rows: [product] });

    const response = await fetch(`${baseUrl}/api/admin/products/${product.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        slug: product.slug,
        name: product.name,
        category: product.category,
        description: product.description,
        priceCents: product.priceCents,
        stockQuantity: product.stockQuantity,
        imageUrls: product.imageUrls,
        status: product.status,
      }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ product });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('update public.products set'),
      [product.slug, product.name, product.category, product.description, product.priceCents,
        product.stockQuantity, product.imageUrls[0], product.imageUrls, product.status, product.id],
    );
  });

  it('rejects invalid product image URLs without writing to the database', async () => {
    const response = await fetch(`${baseUrl}/api/admin/products`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({
        slug: 'space-opera-1',
        name: 'Space Opera #1',
        category: 'comics',
        priceCents: 1200,
        stockQuantity: 8,
        imageUrls: ['javascript:alert(1)'],
        status: 'draft',
      }),
    });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: 'VALIDATION_FAILED',
      fieldErrors: { 'imageUrls.0': expect.any(String) },
    });
    expect(query).toHaveBeenCalledTimes(1);
  });

  it('returns the saved custom countdown target', async () => {
    const targetAt = '2027-04-01T10:00:00.000Z';
    query.mockResolvedValueOnce({ rows: [{ targetAt }] });

    const response = await fetch(`${baseUrl}/api/countdown`);

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ targetAt });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('from public.site_settings where id = 1'));
  });

  it('requires an authenticated admin session to list orders', async () => {
    const response = await fetch(`${baseUrl}/api/admin/orders`);

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: 'ADMIN_AUTH_REQUIRED' });
    expect(query).not.toHaveBeenCalled();
  });

  it('requires an authenticated admin session for organizer writes', async () => {
    const response = await fetch(`${baseUrl}/api/admin`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'list' }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: 'ADMIN_AUTH_REQUIRED' });
    expect(query).not.toHaveBeenCalled();
  });

  it('requires a verified customer session for account data, refunds, and receipts', async () => {
    const responses = await Promise.all([
      fetch(`${baseUrl}/api/account/orders`),
      fetch(`${baseUrl}/api/account/orders/BND-ABC123/refund`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: 'Please review this refund request.' }),
      }),
      fetch(`${baseUrl}/api/orders/BND-ABC123`),
    ]);

    expect(responses.map((response) => response.status)).toEqual([401, 401, 401]);
    for (const response of responses) {
      expect(await response.json()).toMatchObject({ error: 'CUSTOMER_AUTH_REQUIRED' });
    }
    expect(query).not.toHaveBeenCalled();
  });

  it('creates an unverified account and emails a safe return path', async () => {
    vi.stubEnv('SITE_URL', 'http://localhost:5173');
    const account = {
      id: '729726eb-9a7e-435b-a541-0d5774b7879f',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    };
    const clientQuery = vi.fn(async (sql: string) => {
      if (sql.includes('from public.customer_accounts where email')) return { rows: [] };
      if (sql.includes('insert into public.customer_accounts')) return { rows: [account] };
      return { rows: [] };
    });
    connect.mockResolvedValue({ query: clientQuery, release: vi.fn() });
    sendEmail.mockResolvedValue(undefined);

    const response = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: account.name,
        email: account.email,
        password: 'a-private-test-password',
        returnTo: '/checkout',
      }),
    });

    expect(response.status).toBe(202);
    expect(await response.json()).toMatchObject({ message: expect.stringContaining('verification link') });
    expect(connect).toHaveBeenCalledTimes(2);
    expect(sendEmail).toHaveBeenCalledWith(
      account.email,
      'Verify your Banduru account',
      expect.stringContaining('http://localhost:5173/verify-email?token='),
    );
    expect(sendEmail.mock.calls[0][2]).toContain('&returnTo=%2Fcheckout');
  });

  it('rejects external signup return paths before creating an account', async () => {
    const response = await fetch(`${baseUrl}/api/auth/signup`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: 'Ada Lovelace',
        email: 'ada@example.com',
        password: 'a-private-test-password',
        returnTo: '//attacker.example',
      }),
    });

    expect(response.status).toBe(422);
    expect(connect).not.toHaveBeenCalled();
    expect(sendEmail).not.toHaveBeenCalled();
  });

  it('returns recent customer orders to an authenticated admin', async () => {
    const orders = [{
      orderNumber: 'BND-ABC123',
      buyerName: 'Ada Lovelace',
      buyerEmail: 'ada@example.com',
      status: 'paid',
      totalCents: 130_000,
      ticketCount: 1,
      items: [{ eventTitle: 'Comic Con', tierName: 'Day Pass', quantity: 1 }],
    }];
    query.mockResolvedValueOnce({ rows: [organizer] });
    query.mockResolvedValueOnce({ rows: orders });

    const response = await fetch(`${baseUrl}/api/admin/orders`, {
      headers: { Cookie: adminCookie },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ orders });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('order by o.created_at desc'),
    );
    expect(query).toHaveBeenCalledWith(expect.stringContaining('limit 100'));
  });

  it('lists separate organizer users only for administrators', async () => {
    const users = [{
      ...organizer,
      status: 'active',
      createdAt: '2026-12-01T10:00:00.000Z',
    }];
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('from public.organizer_sessions s')) return { rows: [organizer] };
      if (sql.includes('from public.organizer_users')) return { rows: users };
      return { rows: [] };
    });

    const response = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Cookie: adminCookie },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ users, currentUserId: organizer.id });
  });

  it('denies organizer user management to staff accounts', async () => {
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('from public.organizer_sessions s')) {
        return { rows: [{ ...organizer, role: 'staff' }] };
      }
      return { rows: [] };
    });

    const response = await fetch(`${baseUrl}/api/admin/users`, {
      headers: { Cookie: adminCookie },
    });

    expect(response.status).toBe(403);
    expect(await response.json()).toMatchObject({ error: 'ADMIN_ROLE_REQUIRED' });
  });

  it('prevents an organizer from deactivating their own account', async () => {
    const clientQuery = vi.fn(async (sql: string) => {
      if (sql.includes('from public.organizer_users where id')) return { rows: [organizer] };
      return { rows: [] };
    });
    connect.mockResolvedValue({ query: clientQuery, release: vi.fn() });

    const response = await fetch(`${baseUrl}/api/admin/users/${organizer.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ status: 'deactivated' }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'SELF_UPDATE_NOT_ALLOWED' });
    expect(clientQuery).not.toHaveBeenCalledWith(
      expect.stringContaining('update public.organizer_users'),
      expect.anything(),
    );
  });

  it('rejects an incorrect organizer password', async () => {
    const response = await fetch(`${baseUrl}/api/admin/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: organizer.email, password: 'incorrect' }),
    });

    expect(response.status).toBe(401);
    expect(await response.json()).toMatchObject({ error: 'INVALID_ADMIN_CREDENTIALS' });
    expect(response.headers.get('set-cookie')).toBeNull();
  });

  it('refuses to start an admin session with example placeholder credentials', async () => {
    vi.stubEnv('ADMIN_PASSWORD', 'replace-with-a-private-organizer-password');
    vi.stubEnv('ADMIN_SESSION_SECRET', 'replace-with-at-least-32-random-characters');

    const response = await fetch(`${baseUrl}/api/admin/session`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        email: organizer.email,
        password: 'replace-with-a-private-organizer-password',
      }),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({ error: 'ADMIN_AUTH_NOT_CONFIGURED' });
  });

  it('saves a future countdown target', async () => {
    const targetAt = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();
    query.mockResolvedValueOnce({ rows: [organizer] });
    query.mockResolvedValueOnce({ rows: [{ targetAt }] });

    const response = await fetch(`${baseUrl}/api/admin/countdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ targetAt }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ targetAt });
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('on conflict (id) do update'),
      [targetAt],
    );
  });

  it('clears the custom countdown target to restore automatic selection', async () => {
    query.mockResolvedValueOnce({ rows: [organizer] });
    query.mockResolvedValueOnce({ rows: [{ targetAt: null }] });

    const response = await fetch(`${baseUrl}/api/admin/countdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ targetAt: null }),
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ targetAt: null });
    expect(query).toHaveBeenCalledWith(expect.stringContaining('on conflict (id) do update'), [null]);
  });

  it('rejects a past countdown target without querying PostgreSQL', async () => {
    const response = await fetch(`${baseUrl}/api/admin/countdown`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Cookie: adminCookie },
      body: JSON.stringify({ targetAt: '2020-01-01T00:00:00.000Z' }),
    });

    expect(response.status).toBe(422);
    expect(await response.json()).toMatchObject({
      error: 'VALIDATION_FAILED',
      fieldErrors: { targetAt: 'Choose a future date and time.' },
    });
    expect(query).toHaveBeenCalledTimes(1);
    expect(query).not.toHaveBeenCalledWith(
      expect.stringContaining('on conflict (id) do update'),
      expect.anything(),
    );
  });

  it('rejects checkout until a live payment provider is configured', async () => {
    const response = await fetch(`${baseUrl}/api/checkout`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ buyerName: '', items: [], payment: { mpesaPhone: 'invalid' } }),
    });

    expect(response.status).toBe(503);
    expect(await response.json()).toMatchObject({
      error: 'PAYMENT_PROVIDER_UNAVAILABLE',
      message: 'Checkout is unavailable until a live payment provider is configured.',
    });
    expect(query).not.toHaveBeenCalled();
  });

  it('does not expose ticket codes for an unverified legacy order', async () => {
    const customer = {
      id: '930ae270-f81d-4497-ae36-54c527330d42',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    };
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('from public.customer_sessions s')) return { rows: [customer] };
      if (sql.includes('from public.orders o where o.order_number')) {
        return {
          rows: [{
            receipt: { orderNumber: 'BND-ABC123', tickets: [{ code: 'TKT-LEGACY' }] },
            status: 'unverified',
            paymentMethod: 'mpesa_mock',
            paymentPhone: '254712345678',
          }],
        };
      }
      return { rows: [] };
    });

    const response = await fetch(`${baseUrl}/api/orders/BND-ABC123`, {
      headers: { Cookie: 'banduru_customer=legacy-session' },
    });

    expect(response.status).toBe(200);
    expect(await response.json()).toMatchObject({
      status: 'unverified',
      tickets: [],
    });
  });

  it('does not email tickets for an unverified legacy order', async () => {
    const customer = {
      id: '930ae270-f81d-4497-ae36-54c527330d42',
      name: 'Ada Lovelace',
      email: 'ada@example.com',
    };
    query.mockImplementation(async (sql: string) => {
      if (sql.includes('from public.customer_sessions s')) return { rows: [customer] };
      if (sql.includes('from public.orders where order_number')) {
        return {
          rows: [{
            id: 'e5ba2b18-9a26-4d3e-83ee-cf61963c0d75',
            order_number: 'BND-ABC123',
            buyer_name: customer.name,
            buyer_email: customer.email,
            total_cents: 5000,
            created_at: '2026-01-01T00:00:00.000Z',
            confirmation_sent_at: null,
            status: 'unverified',
          }],
        };
      }
      return { rows: [] };
    });

    const response = await fetch(`${baseUrl}/api/ticket-email`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Cookie: 'banduru_customer=legacy-session',
      },
      body: JSON.stringify({ action: 'send', orderNumber: 'BND-ABC123' }),
    });

    expect(response.status).toBe(409);
    expect(await response.json()).toMatchObject({ error: 'PAYMENT_NOT_CONFIRMED' });
    expect(query).not.toHaveBeenCalledWith(expect.stringContaining('from public.order_items'), expect.anything());
    expect(sendEmail).not.toHaveBeenCalled();
  });
});

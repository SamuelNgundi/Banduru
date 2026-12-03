import { createHmac } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { pool } from './db.js';
import { createOpaqueToken, hashPassword, verifyPassword } from './customer-auth.js';

const COOKIE_NAME = 'banduru_admin';
const SESSION_TTL_SECONDS = 8 * 60 * 60;
export const ORGANIZER_USERS_LOCK_ID = 714_038_222;
const DUMMY_PASSWORD_HASH = `scrypt$16384$${'0'.repeat(32)}$${'0'.repeat(128)}`;

export interface OrganizerIdentity {
  id: string;
  name: string;
  email: string;
  role: 'admin' | 'staff';
}

declare global {
  namespace Express {
    interface Request {
      organizer?: OrganizerIdentity;
    }
  }
}

export function hashAdminSessionToken(token: string) {
  const secret = sessionSecret();
  if (!secret) return '';
  return createHmac('sha256', secret).update(token).digest('hex');
}

function sessionSecret() {
  const secret = process.env.ADMIN_SESSION_SECRET;
  return secret && secret.length >= 32 && !secret.startsWith('replace-with-') ? secret : null;
}

function bootstrapCredentials() {
  const email = process.env.ADMIN_BOOTSTRAP_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;
  if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email)
    || !password || password.length < 12 || password.startsWith('replace-with-')) {
    return null;
  }
  return { email, password };
}

function sessionCookie(token: string, maxAge: number) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${COOKIE_NAME}=${token}; HttpOnly; SameSite=Strict; Path=/api/admin; Max-Age=${maxAge}${secure}`;
}

function getSessionToken(req: Request) {
  const cookie = req.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${COOKIE_NAME}=`));
  return cookie?.slice(COOKIE_NAME.length + 1);
}

export async function ensureBootstrapAdmin() {
  if (!sessionSecret()) {
    throw new Error('Set ADMIN_SESSION_SECRET to at least 32 random characters before starting the API.');
  }
  const credentials = bootstrapCredentials();
  if (!credentials) {
    throw new Error('Set ADMIN_BOOTSTRAP_EMAIL and a private ADMIN_PASSWORD of at least 12 characters before starting the API.');
  }

  const client = await pool.connect();
  try {
    await client.query('begin');
    await client.query('select pg_advisory_xact_lock($1::bigint)', [ORGANIZER_USERS_LOCK_ID]);
    const existing = await client.query('select 1 from public.organizer_users limit 1');
    if (existing.rowCount === 0) {
      const passwordHash = await hashPassword(credentials.password);
      await client.query(
        `insert into public.organizer_users (name, email, password_hash, role, status)
         values ($1, $2, $3, 'admin', 'active')`,
        ['Organizer', credentials.email, passwordHash],
      );
      console.info(`Created initial organizer admin for ${credentials.email}.`);
    }
    await client.query('commit');
  } catch (error) {
    await client.query('rollback');
    throw error;
  } finally {
    client.release();
  }
}

export async function resolveAdminSession(req: Request): Promise<OrganizerIdentity | null> {
  const token = getSessionToken(req);
  if (!token || !sessionSecret()) return null;
  const { rows } = await pool.query(
    `select u.id, u.name, u.email, u.role
     from public.organizer_sessions s
     join public.organizer_users u on u.id = s.user_id
     where s.token_hash = $1 and s.expires_at > now() and u.status = 'active'`,
    [hashAdminSessionToken(token)],
  );
  return rows[0] ?? null;
}

export async function startAdminSession(email: string, password: string, res: Response) {
  if (!sessionSecret()) return { error: 'not-configured' } as const;
  const { rows } = await pool.query(
    `select id, name, email, role, status, password_hash as "passwordHash"
     from public.organizer_users where email = $1`,
    [email.trim().toLowerCase()],
  );
  const account = rows[0];
  const validPassword = await verifyPassword(
    password,
    account?.passwordHash ?? DUMMY_PASSWORD_HASH,
  );
  if (!account || account.status !== 'active' || !validPassword) {
    return { error: 'invalid-credentials' } as const;
  }

  await createAdminSession(account.id, res);
  return {
    user: {
      id: account.id,
      name: account.name,
      email: account.email,
      role: account.role as OrganizerIdentity['role'],
    },
  } as const;
}

export async function createAdminSession(userId: string, res: Response) {
  const secret = sessionSecret();
  if (!secret) throw new Error('ADMIN_SESSION_SECRET is not configured.');
  const token = createOpaqueToken();
  await pool.query(
    `insert into public.organizer_sessions (token_hash, user_id, expires_at)
     values ($1, $2, now() + ($3 * interval '1 second'))`,
    [hashAdminSessionToken(token), userId, SESSION_TTL_SECONDS],
  );
  res.setHeader('Set-Cookie', sessionCookie(token, SESSION_TTL_SECONDS));
}

export async function clearAdminSession(req: Request, res: Response) {
  const token = getSessionToken(req);
  if (token) {
    await pool.query('delete from public.organizer_sessions where token_hash = $1', [hashAdminSessionToken(token)]);
  }
  res.setHeader('Set-Cookie', sessionCookie('', 0));
}

export function requireAdminSession(req: Request, res: Response, next: NextFunction) {
  void resolveAdminSession(req).then((organizer) => {
    if (!organizer) {
      res.status(401).json({
        error: 'ADMIN_AUTH_REQUIRED',
        message: 'Organizer access is required. Sign in and try again.',
      });
      return;
    }
    req.organizer = organizer;
    next();
  }).catch(next);
}

export function requireAdminRole(req: Request, res: Response, next: NextFunction) {
  if (req.organizer?.role === 'admin') {
    next();
    return;
  }
  res.status(403).json({
    error: 'ADMIN_ROLE_REQUIRED',
    message: 'Only an organizer administrator can manage staff accounts.',
  });
}

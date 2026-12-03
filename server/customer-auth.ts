import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { pool } from './db.js';

const SESSION_COOKIE = 'banduru_customer';
const SESSION_LIFETIME_SECONDS = 60 * 60 * 24 * 30;
const PASSWORD_HASH_BYTES = 64;

export interface CustomerIdentity {
  id: string;
  name: string;
  email: string;
}

declare global {
  namespace Express {
    interface Request {
      customer?: CustomerIdentity;
    }
  }
}

function digest(value: string) {
  return createHash('sha256').update(value).digest('hex');
}

export function createOpaqueToken() {
  return randomBytes(32).toString('base64url');
}

export function hashOpaqueToken(token: string) {
  return digest(token);
}

function derivePassword(password: string, salt: Buffer) {
  return new Promise<Buffer>((resolve, reject) => {
    scrypt(password, salt, PASSWORD_HASH_BYTES, { N: 16_384, r: 8, p: 1 }, (error, key) => {
      if (error) reject(error);
      else resolve(key as Buffer);
    });
  });
}

export async function hashPassword(password: string) {
  const salt = randomBytes(16);
  const key = await derivePassword(password, salt);
  return `scrypt$16384$${salt.toString('hex')}$${key.toString('hex')}`;
}

export async function verifyPassword(password: string, storedHash: string) {
  const [algorithm, cost, saltHex, keyHex, ...rest] = storedHash.split('$');
  if (algorithm !== 'scrypt' || cost !== '16384' || !saltHex || !keyHex || rest.length > 0) {
    return false;
  }
  const salt = Buffer.from(saltHex, 'hex');
  const expected = Buffer.from(keyHex, 'hex');
  if (salt.length !== 16 || expected.length !== PASSWORD_HASH_BYTES) return false;
  const actual = await derivePassword(password, salt);
  return timingSafeEqual(actual, expected);
}

function cookie(token: string, maxAge: number) {
  const secure = process.env.NODE_ENV === 'production' ? '; Secure' : '';
  return `${SESSION_COOKIE}=${token}; HttpOnly; SameSite=Lax; Path=/api; Max-Age=${maxAge}${secure}`;
}

function cookieToken(req: Request) {
  const entry = req.headers.cookie?.split(';').map((part) => part.trim())
    .find((part) => part.startsWith(`${SESSION_COOKIE}=`));
  return entry?.slice(SESSION_COOKIE.length + 1);
}

export async function startCustomerSession(accountId: string, res: Response) {
  const token = createOpaqueToken();
  await pool.query(
    `insert into public.customer_sessions (token_hash, account_id, expires_at)
     values ($1, $2, now() + ($3 * interval '1 second'))`,
    [digest(token), accountId, SESSION_LIFETIME_SECONDS],
  );
  res.setHeader('Set-Cookie', cookie(token, SESSION_LIFETIME_SECONDS));
}

export function clearCustomerSession(res: Response) {
  res.setHeader('Set-Cookie', cookie('', 0));
}

export async function customerFromRequest(req: Request): Promise<CustomerIdentity | null> {
  const token = cookieToken(req);
  if (!token) return null;
  const { rows } = await pool.query(
    `select a.id, a.name, a.email
     from public.customer_sessions s
     join public.customer_accounts a on a.id = s.account_id
     where s.token_hash = $1 and s.expires_at > now() and a.email_verified_at is not null`,
    [digest(token)],
  );
  return rows[0] ?? null;
}

export function requireCustomer(req: Request, res: Response, next: NextFunction) {
  void customerFromRequest(req).then((customer) => {
    if (!customer) {
      res.status(401).json({
        error: 'CUSTOMER_AUTH_REQUIRED',
        message: 'Sign in with a verified account to continue.',
      });
      return;
    }
    req.customer = customer;
    next();
  }).catch(next);
}

export async function endCustomerSession(req: Request, res: Response) {
  const token = cookieToken(req);
  if (token) {
    await pool.query('delete from public.customer_sessions where token_hash = $1', [digest(token)]);
  }
  clearCustomerSession(res);
}

import { readdir, readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';

const migrationsDirectory = fileURLToPath(new URL('../server/migrations/', import.meta.url));
const migrationsLockKey = 714_038_221;

export async function migrateDatabase() {
  const client = await pool.connect();
  let lockAcquired = false;

  try {
    await client.query('select pg_advisory_lock($1::bigint)', [migrationsLockKey]);
    lockAcquired = true;

    await client.query(`
      create table if not exists public.schema_migrations (
        name text primary key,
        applied_at timestamptz not null default now()
      )
    `);

    const files = (await readdir(migrationsDirectory))
      .filter((name) => name.endsWith('.sql'))
      .sort();

    for (const name of files) {
      const alreadyApplied = await client.query(
        'select 1 from public.schema_migrations where name = $1',
        [name],
      );
      if (alreadyApplied.rowCount) continue;

      const sql = await readFile(join(migrationsDirectory, name), 'utf8');
      await client.query('begin');
      try {
        await client.query(sql);
        await client.query('insert into public.schema_migrations (name) values ($1)', [name]);
        await client.query('commit');
        console.info(`Applied ${name}`);
      } catch (error) {
        await client.query('rollback');
        throw error;
      }
    }
  } finally {
    try {
      if (lockAcquired) {
        await client.query('select pg_advisory_unlock($1::bigint)', [migrationsLockKey]);
      }
    } finally {
      client.release();
    }
  }
}

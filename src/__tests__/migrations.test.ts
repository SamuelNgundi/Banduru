// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { clientQuery, connect, release } = vi.hoisted(() => ({
  clientQuery: vi.fn(),
  connect: vi.fn(),
  release: vi.fn(),
}));

vi.mock('../../server/db.js', () => ({
  pool: { connect },
}));

import { migrateDatabase } from '../../server/migrations.js';

describe('database migration runner', () => {
  beforeEach(() => {
    clientQuery.mockReset().mockImplementation(async (sql: string) => {
      if (sql.includes('select 1 from public.schema_migrations')) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 1 };
    });
    connect.mockReset().mockResolvedValue({ query: clientQuery, release });
    release.mockReset();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('serializes migration runs and applies pending SQL files', async () => {
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});

    await migrateDatabase();

    const statements = clientQuery.mock.calls.map(([sql]) => String(sql));
    expect(statements[0]).toContain('pg_advisory_lock');
    expect(statements).toContainEqual(expect.stringContaining('create table if not exists public.site_settings'));
    expect(statements[statements.length - 1]).toContain('pg_advisory_unlock');
    expect(log).toHaveBeenCalledWith('Applied 20261126120000_add_countdown_setting.sql');
    expect(log).toHaveBeenCalledWith('Applied 20261202140000_remove_demo_catalogue.sql');
    expect(log).toHaveBeenCalledWith('Applied 20261202150000_add_products.sql');
    expect(log).toHaveBeenCalledWith('Applied 20261203120000_add_product_image_gallery.sql');
    expect(log).toHaveBeenCalledWith('Applied 20261204010000_add_event_image_gallery.sql');
    expect(release).toHaveBeenCalledOnce();
  });

  it('skips migrations already recorded in the database', async () => {
    clientQuery.mockImplementation(async (sql: string) => (
      sql.includes('select 1 from public.schema_migrations')
        ? { rows: [{ '?column?': 1 }], rowCount: 1 }
        : { rows: [], rowCount: 1 }
    ));

    await migrateDatabase();

    expect(clientQuery.mock.calls.some(([sql]) => String(sql).includes('create table if not exists public.site_settings'))).toBe(false);
    expect(clientQuery).toHaveBeenCalledWith('select pg_advisory_unlock($1::bigint)', [714_038_221]);
    expect(release).toHaveBeenCalledOnce();
  });
});

// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const { connect } = vi.hoisted(() => ({ connect: vi.fn() }));

vi.mock('../../server/db.js', () => ({
  pool: { connect },
}));

import { ensureBootstrapAdmin } from '../../server/admin-auth.js';
import { verifyPassword } from '../../server/customer-auth.js';

describe('organizer admin bootstrap', () => {
  beforeEach(() => {
    vi.stubEnv('ADMIN_BOOTSTRAP_EMAIL', 'owner@example.com');
    vi.stubEnv('ADMIN_PASSWORD', 'private-bootstrap-password');
    vi.stubEnv('ADMIN_SESSION_SECRET', 'a-test-secret-long-enough-for-session-signing');
    connect.mockReset();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it('creates the first administrator only when no organizer accounts exist', async () => {
    const clientQuery = vi.fn(async (sql: string) => {
      if (sql.includes('select 1 from public.organizer_users')) {
        return { rows: [], rowCount: 0 };
      }
      return { rows: [], rowCount: 1 };
    });
    connect.mockResolvedValue({ query: clientQuery, release: vi.fn() });
    const log = vi.spyOn(console, 'info').mockImplementation(() => {});

    await ensureBootstrapAdmin();

    const insertCall = clientQuery.mock.calls.find(([sql]) => sql.includes('insert into public.organizer_users'));
    expect(insertCall).toBeDefined();
    expect(insertCall?.[1]?.slice(0, 2)).toEqual(['Organizer', 'owner@example.com']);
    expect(await verifyPassword('private-bootstrap-password', insertCall?.[1]?.[2] as string)).toBe(true);
    expect(clientQuery).toHaveBeenCalledWith(
      expect.stringContaining('pg_advisory_xact_lock'),
      [714_038_222],
    );
    expect(clientQuery).toHaveBeenCalledWith('commit');
    expect(log).toHaveBeenCalledWith('Created initial organizer admin for owner@example.com.');
  });

  it('never overwrites existing organizer accounts', async () => {
    const clientQuery = vi.fn(async (sql: string) => sql.includes('select 1 from public.organizer_users')
      ? { rows: [{ '?column?': 1 }], rowCount: 1 }
      : { rows: [], rowCount: 1 });
    connect.mockResolvedValue({ query: clientQuery, release: vi.fn() });

    await ensureBootstrapAdmin();

    expect(clientQuery.mock.calls.some(([sql]) => sql.includes('insert into public.organizer_users'))).toBe(false);
    expect(clientQuery).toHaveBeenCalledWith('commit');
  });

  it('fails startup if bootstrap credentials are missing', async () => {
    vi.stubEnv('ADMIN_BOOTSTRAP_EMAIL', '');

    await expect(ensureBootstrapAdmin()).rejects.toThrow('ADMIN_BOOTSTRAP_EMAIL');
    expect(connect).not.toHaveBeenCalled();
  });
});

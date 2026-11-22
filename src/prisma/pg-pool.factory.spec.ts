import { requiresSsl } from './pg-pool.factory';

describe('requiresSsl', () => {
  it('does not force SSL for local Docker Postgres even when NODE_ENV=production', () => {
    expect(
      requiresSsl(
        'postgresql://postgres:secret@postgres:5432/oam?schema=public',
        {
          NODE_ENV: 'production',
        },
      ),
    ).toBe(false);
  });

  it('enables SSL for managed cloud hosts or sslmode=require', () => {
    expect(
      requiresSsl('postgresql://u:p@db.example.supabase.co:5432/postgres', {}),
    ).toBe(true);
    expect(
      requiresSsl('postgresql://u:p@host:5432/oam?sslmode=require', {}),
    ).toBe(true);
    expect(
      requiresSsl('postgresql://u:p@postgres:5432/oam', {
        DATABASE_SSL: 'true',
      }),
    ).toBe(true);
  });

  it('respects explicit disable overrides', () => {
    expect(
      requiresSsl('postgresql://u:p@db.neon.tech:5432/oam?sslmode=disable', {}),
    ).toBe(false);
    expect(
      requiresSsl('postgresql://u:p@db.neon.tech:5432/oam', {
        DATABASE_SSL: 'false',
      }),
    ).toBe(false);
  });
});

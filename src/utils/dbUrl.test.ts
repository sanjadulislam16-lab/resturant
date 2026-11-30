import test from 'node:test';
import assert from 'node:assert/strict';
import { resolveDbTarget, validatePostgresUrl } from './dbUrl';

test('rejects Supabase publishable keys and falls back to SQL_HOST when available', () => {
  const check = validatePostgresUrl('sb_publishable_demo_key_12345');
  assert.equal(check.valid, false);

  const resolved = resolveDbTarget({
    DATABASE_URL: 'sb_publishable_demo_key_12345',
    SQL_HOST: '/app/cloudsql/demo-instance',
    SQL_DB_NAME: 'cloud_sql_development_database',
    SQL_USER: 'ai_studio_app_user',
  });
  assert.equal(resolved.mode, 'params');
  assert.ok(resolved.warning?.includes('Supabase API key'));
});

test('rejects placeholder connection strings and encodes extra @ in password', () => {
  const placeholderCheck = validatePostgresUrl(
    'postgresql://postgres.<PROJECT_REF>:<PASSWORD>@aws-0-<REGION>.pooler.supabase.com:6543/postgres'
  );
  assert.equal(placeholderCheck.valid, false);

  const rawAtCheck = validatePostgresUrl(
    'postgresql://postgres.abcd1234:Sanjadul@19091@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres'
  );
  assert.equal(rawAtCheck.valid, true);
  if (rawAtCheck.valid) {
    assert.equal(
      rawAtCheck.url,
      'postgresql://postgres.abcd1234:Sanjadul%4019091@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres'
    );
  }
});

test('strips sslmode query param for remote pooler connections so rejectUnauthorized=false holds', () => {
  const resolved = resolveDbTarget({
    DATABASE_URL:
      'postgresql://postgres.abcd1234:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres?sslmode=require',
  });
  assert.equal(resolved.mode, 'connection_string');
  assert.equal(resolved.isLocal, false);
  assert.equal(
    resolved.connectionString,
    'postgresql://postgres.abcd1234:pass@aws-0-ap-southeast-1.pooler.supabase.com:6543/postgres'
  );

  const sessionPooler = resolveDbTarget({
    DATABASE_URL:
      'postgresql://postgres.abcd1234:pass@aws-0-ap-northeast-1.pooler.supabase.com:5432/postgres',
  });
  assert.equal(
    sessionPooler.connectionString,
    'postgresql://postgres.abcd1234:pass@aws-0-ap-northeast-1.pooler.supabase.com:6543/postgres'
  );
});

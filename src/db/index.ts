import { drizzle } from 'drizzle-orm/node-postgres';
import { Pool, type PoolConfig } from 'pg';
import * as schema from './schema.ts';
import { resolveDbTarget } from '../utils/dbUrl.ts';

declare global {
  var _postgresPool: Pool | undefined;
}

function buildPoolConfig(): PoolConfig {
  const target = resolveDbTarget(process.env);
  if (target.warning) {
    console.warn(target.warning);
  }
  if (target.error) {
    console.error(target.error);
  }

  if (target.mode === 'connection_string' && target.connectionString) {
    const isServerless = Boolean(process.env.VERCEL || process.env.NETLIFY || process.env.AWS_LAMBDA_FUNCTION_NAME);
    return {
      connectionString: target.connectionString,
      ssl: target.isLocal ? false : { rejectUnauthorized: false },
      max: isServerless ? 1 : 2,
      idleTimeoutMillis: 5000,
      connectionTimeoutMillis: 15000,
      allowExitOnIdle: true,
    };
  }

  return {
    host: process.env.SQL_HOST,
    user: process.env.SQL_USER,
    password: process.env.SQL_PASSWORD,
    database: process.env.SQL_DB_NAME,
    max: 12,
    connectionTimeoutMillis: 15000,
  };
}

export const createPool = () => {
  if (!global._postgresPool) {
    global._postgresPool = new Pool(buildPoolConfig());

    global._postgresPool.on('error', (err) => {
      console.error('Unexpected error on idle SQL pool client:', err);
    });
  }
  return global._postgresPool;
};

const pool = createPool();
export const db = drizzle(pool, { schema });

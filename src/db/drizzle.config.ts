import { defineConfig } from 'drizzle-kit';
import * as dotenv from 'dotenv';
import { resolveDbTarget } from '../utils/dbUrl.ts';

dotenv.config();

const target = resolveDbTarget(process.env);
const connectionString =
  target.mode === 'connection_string' && !target.error ? target.connectionString : undefined;

const dbCredentials = connectionString
  ? {
      url: connectionString,
      ssl: (target.isLocal ? false : 'require') as boolean | 'require',
    }
  : (() => {
      const sqlHost = process.env.SQL_HOST;
      const sqlDbName = process.env.SQL_DB_NAME;
      const user = process.env.SQL_ADMIN_USER;
      const password = process.env.SQL_ADMIN_PASSWORD;

      if (!sqlHost) throw new Error('SQL_HOST or DATABASE_URL must be set in environment variables.');
      if (!sqlDbName) throw new Error('SQL_DB_NAME or DATABASE_URL must be set in environment variables.');
      if (!user) throw new Error('SQL_ADMIN_USER or DATABASE_URL must be set in environment variables.');
      if (!password) throw new Error('SQL_ADMIN_PASSWORD or DATABASE_URL must be set in environment variables.');

      return {
        host: sqlHost,
        user,
        password,
        database: sqlDbName,
        ssl: false,
      };
    })();

export default defineConfig({
  schema: './src/db/schema.ts',
  out: './drizzle',
  dialect: 'postgresql',
  schemaFilter: ['public'],
  dbCredentials,
  verbose: true,
});

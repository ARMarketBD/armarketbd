import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';
import { resolveActiveConnection } from './database/connection';

// Follows DB_CONNECTION / DB_DATABASE / DB_URL (see config/database.ts).
// mysql and pgsql are rejected by resolveActiveConnection() until their schema and migrations exist.
const connection = resolveActiveConnection();
if (connection.driver !== 'sqlite') {
  throw new Error('Unreachable: only the sqlite driver is implemented.');
}

export default defineConfig({
  schema: './app/Models/schema.ts',
  out: './database/migrations',
  dialect: 'sqlite',
  dbCredentials: {
    url: `file:${connection.database}`,
  },
});

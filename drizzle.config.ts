import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';
import { resolveConnection } from './database/connection';

const connection = resolveConnection();

if (connection.driver === 'sqlite') {
  export default defineConfig({
    schema: './app/Models/schema.ts',
    out: './database/migrations/sqlite',
    dialect: 'sqlite',
    dbCredentials: { url: `file:${connection.database}` },
  });
} else if (connection.driver === 'pgsql') {
  export default defineConfig({
    schema: './app/Models/schema.pg.ts',
    out: './database/migrations/pgsql',
    dialect: 'postgresql',
    dbCredentials: {
      host: connection.host,
      port: connection.port,
      user: connection.username,
      password: connection.password,
      database: connection.database,
      ssl: connection.ssl,
    },
  });
} else {
  export default defineConfig({
    schema: './app/Models/schema.mysql.ts',
    out: './database/migrations/mysql',
    dialect: 'mysql',
    dbCredentials: {
      host: connection.host,
      port: connection.port,
      user: connection.username,
      password: connection.password,
      database: connection.database,
      ssl: connection.ssl,
    },
  });
}

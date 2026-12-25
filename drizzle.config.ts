import 'dotenv/config';
import { defineConfig } from 'drizzle-kit';
import { resolveConnection } from './database/connection';

const connection = resolveConnection();

const config = connection.driver === 'sqlite'
  ? defineConfig({
      schema: './app/Models/schema.ts',
      out: './database/migrations/sqlite',
      dialect: 'sqlite',
      dbCredentials: { url: `file:${connection.database}` },
    })
  : connection.driver === 'pgsql'
    ? defineConfig({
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
      })
    : defineConfig({
        schema: './app/Models/schema.mysql.ts',
        out: './database/migrations/mysql',
        dialect: 'mysql',
        dbCredentials: {
          host: connection.host,
          port: connection.port,
          user: connection.username,
          password: connection.password,
          database: connection.database,
          // CI's disposable MySQL service uses a self-signed certificate.
          // Production deployments should provide a trusted CA when DB_SSL=true.
          ssl: connection.ssl ? { rejectUnauthorized: false } : undefined,
        },
      });

export default config;

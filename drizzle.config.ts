import { defineConfig } from 'drizzle-kit';

export default defineConfig({
  schema: './app/Models/schema.ts',
  out: './database/migrations',
  dialect: 'sqlite',
  dbCredentials: {
    url: 'file:storage/data/sqlite.db',
  },
});

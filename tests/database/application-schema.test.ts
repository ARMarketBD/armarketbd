import { describe, expect, it } from 'vitest';
import { getTableName } from 'drizzle-orm';
import { activeSchema, database, drizzleDb } from '../../database/drizzle';

describe(`application schema: ${database.dialect}`, () => {
  it.each(Object.entries(activeSchema).map(([name, table]) => [name, table] as const))(
    'reads every column of %s through Drizzle',
    async (_name, table) => {
      await expect(drizzleDb.select().from(table).limit(1)).resolves.toBeInstanceOf(Array);
      const rows = await database.prepare(`SELECT COUNT(*) AS total FROM ${getTableName(table)}`).get();
      expect(Number(rows.total)).toBeGreaterThanOrEqual(0);
    }
  );
});

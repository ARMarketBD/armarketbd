import { describe, expect, it } from 'vitest';
import { getTableName } from 'drizzle-orm';
import { getTableConfig as getSqliteTableConfig } from 'drizzle-orm/sqlite-core';
import { getTableConfig as getPgTableConfig } from 'drizzle-orm/pg-core';
import { getTableConfig as getMysqlTableConfig } from 'drizzle-orm/mysql-core';
import * as sqliteSchema from '../../app/Models/schema';
import * as pgSchema from '../../app/Models/schema.pg';
import * as mysqlSchema from '../../app/Models/schema.mysql';

type SchemaModule = Record<string, unknown>;

function describeSchema(
  schema: SchemaModule,
  getConfig: (table: any) => { columns: Array<{ name: string }> },
) {
  return Object.fromEntries(
    Object.entries(schema).map(([exportName, table]) => {
      const config = getConfig(table);
      return [
        exportName,
        {
          tableName: getTableName(table as any),
          columns: config.columns.map((column) => column.name).sort(),
        },
      ];
    }),
  );
}

describe('database dialect schema parity', () => {
  const sqlite = describeSchema(sqliteSchema, getSqliteTableConfig);
  const postgres = describeSchema(pgSchema, getPgTableConfig);
  const mysql = describeSchema(mysqlSchema, getMysqlTableConfig);

  it('defines the same exported tables for all supported dialects', () => {
    expect(Object.keys(postgres).sort()).toEqual(Object.keys(sqlite).sort());
    expect(Object.keys(mysql).sort()).toEqual(Object.keys(sqlite).sort());
  });

  it('preserves table names and column names across dialects', () => {
    expect(postgres).toEqual(sqlite);
    expect(mysql).toEqual(sqlite);
  });
});

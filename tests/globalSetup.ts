import 'dotenv/config';
import { resolveConnection } from '../database/connection';
import { dropTestDatabases } from '../database/testDatabase';

/** Removes the per-file databases that a PostgreSQL or MySQL test run created. */
export default function setup() {
  const connection = resolveConnection();
  if (connection.driver === 'sqlite') return;
  const run = `r${process.pid}`;
  process.env.AR_TEST_RUN_ID = run;
  return () => dropTestDatabases(connection, run);
}

import { describe, expect, it, vi } from 'vitest';
import { DatabaseClient } from '../../database/client';
import { MysqlTransaction, PostgresTransaction } from '../../database/network';

const lost = () => Object.assign(new Error('Connection lost'), { code: 'ECONNRESET' });

/** A connection that answers each statement from `answers`, or throws it when it is an error. */
function connection(answers: Record<string, unknown>) {
  const query = vi.fn(async (sql: string) => {
    const key = Object.keys(answers).find((start) => sql.startsWith(start));
    const answer = key ? answers[key] : {};
    if (answer instanceof Error) throw answer;
    return answer;
  });
  return { query, release: vi.fn(), destroy: vi.fn() };
}
const run = (session: any) =>
  new DatabaseClient(() => ({ dialect: 'sqlite', singleConnection: false, begin: async () => session }) as any).transaction(async () => 'saved');

describe('the end of a PostgreSQL transaction', () => {
  it('succeeds only when the server says COMMIT', async () => {
    const good = connection({ COMMIT: { command: 'COMMIT' } });
    expect(await run(new PostgresTransaction(good as any))).toBe('saved');
    expect(good.release).toHaveBeenCalledWith();

    const undone = connection({ COMMIT: { command: 'ROLLBACK' } });
    await expect(run(new PostgresTransaction(undone as any))).rejects.toThrow('rolled the transaction back');
    expect(undone.release).toHaveBeenCalledWith(true);
  });

  it('reports a connection lost during COMMIT as unknown, and drops the connection', async () => {
    const client = connection({ COMMIT: lost() });
    await expect(run(new PostgresTransaction(client as any))).rejects.toMatchObject({ kind: 'connection', code: 'COMMIT_UNKNOWN' });
    expect(client.release).toHaveBeenCalledWith(true);
  });

  it('drops the connection when ROLLBACK fails', async () => {
    const client = connection({ ROLLBACK: lost() });
    await expect(new PostgresTransaction(client as any).rollback()).rejects.toThrow('Connection lost');
    expect(client.release).toHaveBeenCalledWith(true);
  });
});

describe('the end of a MySQL transaction', () => {
  it('reports a connection lost during COMMIT as unknown, and closes the connection', async () => {
    const client = connection({ COMMIT: lost() });
    await expect(run(new MysqlTransaction(client as any, 'lock'))).rejects.toMatchObject({ code: 'COMMIT_UNKNOWN' });
    expect(client.destroy).toHaveBeenCalled();
  });

  it.each([['fails', lost()], ['finds no lock', [[{ released: 0 }]]]])(
    'still reports saved data as saved when releasing the lock %s',
    async (_name, answer) => {
      const client = connection({ 'SELECT RELEASE_LOCK': answer });
      expect(await run(new MysqlTransaction(client as any, 'lock'))).toBe('saved');
      expect(client.destroy).toHaveBeenCalled();
      expect(client.release).not.toHaveBeenCalled();
    }
  );
});

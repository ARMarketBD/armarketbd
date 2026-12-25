import '../../bootstrap/asyncHandlers';
import express from 'express';
import http from 'http';
import type { AddressInfo } from 'net';
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import { database } from '../../database/drizzle';
import { DatabaseError } from '../../database/errors';
import { healthRouter } from '../../routes/healthRoutes';

let server: http.Server;
let base = '';

beforeAll(async () => {
  const app = express();
  app.use('/api/health', healthRouter);
  app.get('/rejects', async () => Promise.reject(new Error('late')));
  app.get('/throws', () => {
    throw new Error('now');
  });
  app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
    res.status(500).json({ error: err.message });
  });
  server = app.listen(0);
  await new Promise((resolve) => server.once('listening', resolve));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});
afterAll(() => new Promise((resolve) => server.close(resolve)));
afterEach(() => vi.restoreAllMocks());

const get = async (path: string) => {
  const response = await fetch(base + path);
  return { status: response.status, body: await response.json() };
};

describe('health routes', () => {
  it('names the engine that answered', async () => {
    expect(await get('/api/health')).toMatchObject({
      status: 200,
      body: { status: 'ok', database: { driver: process.env.DB_CONNECTION || 'sqlite', status: 'ok' } },
    });
  });

  it('reports a database outage without details, and stays alive', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    vi.spyOn(database, 'ping').mockRejectedValue(new DatabaseError('connection', 'host 10.0.0.1 refused user admin'));
    const health = await get('/api/health');
    expect(health).toMatchObject({ status: 503, body: { status: 'unavailable', database: { status: 'unavailable' } } });
    expect(JSON.stringify(health.body)).not.toContain('10.0.0.1');
    expect((await get('/api/health/live')).status).toBe(200);
  });
});

describe('async route handlers', () => {
  it('send a rejection to the error middleware instead of leaving the request open', async () => {
    expect(await get('/rejects')).toEqual({ status: 500, body: { error: 'late' } });
    expect(await get('/throws')).toEqual({ status: 500, body: { error: 'now' } });
  });
});

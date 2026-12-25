import { Router } from 'express';
import { database } from '../database/drizzle';

const SERVICE = 'AR Market BD Auth API';
const PING_TIMEOUT_MS = 3000;

async function databaseResponds(): Promise<boolean> {
  let timer: NodeJS.Timeout | undefined;
  try {
    await Promise.race([
      database.ping(),
      new Promise((_resolve, reject) => {
        timer = setTimeout(() => reject(new Error('The database did not answer in time.')), PING_TIMEOUT_MS);
      }),
    ]);
    return true;
  } catch (err) {
    console.error('[Health] Database check failed:', (err as Error).message);
    return false;
  } finally {
    clearTimeout(timer);
  }
}

export const healthRouter = Router();

/** The process is up. It says nothing about the database, so an outage there does not cause restarts. */
healthRouter.get('/live', (_req, res) => {
  res.json({ status: 'ok', service: SERVICE, timestamp: new Date().toISOString() });
});

/** The app can serve requests: the configured database answers. */
healthRouter.get('/', async (_req, res) => {
  const ready = await databaseResponds();
  res.status(ready ? 200 : 503).json({
    status: ready ? 'ok' : 'unavailable',
    service: SERVICE,
    database: { driver: database.dialect, status: ready ? 'ok' : 'unavailable' },
    timestamp: new Date().toISOString(),
  });
});

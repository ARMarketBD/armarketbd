// Starts the real login API against the database in the current folder and tries each login once.
import express from 'express';
import cookieParser from 'cookie-parser';
import { authRouter } from '../../../routes/authRoutes';
import { adminRouter } from '../../../routes/adminRoutes';

const attempts: { email: string; password: string; role?: string }[] = JSON.parse(process.env.LOGIN_ATTEMPTS || '[]');

const app = express();
app.use(express.json());
app.use(cookieParser());
app.use('/api/auth', authRouter);
app.use('/api/admin', adminRouter);

const server = app.listen(0, '127.0.0.1', async () => {
  const base = `http://127.0.0.1:${(server.address() as any).port}`;
  const results = [];
  for (const attempt of attempts) {
    const login = await fetch(`${base}/api/auth/login`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'X-Requested-With': 'XMLHttpRequest' },
      body: JSON.stringify(attempt),
    });
    const body: any = await login.json();
    const cookie = login.headers.getSetCookie().map((c) => c.split(';')[0]).join('; ');
    const admin = await fetch(`${base}/api/admin/delivery-settings`, { headers: { cookie } });
    results.push({ status: login.status, error: body.error, role: body.user?.role, adminStatus: admin.status });
  }
  process.stdout.write(`\nRESULT:${JSON.stringify(results)}\n`);
  process.exit(0);
});

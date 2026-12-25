import bcrypt from 'bcryptjs';
import { db } from '../Repositories/db';

/**
 * Creates the configured first administrator once.
 * Existing accounts are never promoted or have their passwords changed here.
 */
export async function ensureBootstrapAdmin(): Promise<void> {
  const appEnv = String(process.env.APP_ENV || process.env.NODE_ENV || 'development').toLowerCase();
  if (appEnv !== 'production') return;

  const email = String(process.env.BOOTSTRAP_ADMIN_EMAIL || '').trim().toLowerCase();
  const password = String(process.env.BOOTSTRAP_ADMIN_PASSWORD || '');

  if (!email || !password) {
    throw new Error(
      'Production startup requires BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD to be configured.'
    );
  }
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    throw new Error('BOOTSTRAP_ADMIN_EMAIL must be a valid email address.');
  }
  if (password.length < 16 || password !== password.trim()) {
    throw new Error('BOOTSTRAP_ADMIN_PASSWORD must be at least 16 characters and have no leading or trailing spaces.');
  }

  const existing = await db.findUserByEmail(email);
  if (existing) {
    if (existing.role !== 'admin') {
      throw new Error('The configured bootstrap admin email already belongs to a non-admin account.');
    }
    console.log(`[Admin Bootstrap] Administrator account already exists: ${email}`);
    return;
  }

  const password_hash = await bcrypt.hash(password, 12);
  await db.createUser({
    name: 'Platform Administrator',
    email,
    password_hash,
    role: 'admin',
    admin_type: 'super_admin',
    is_verified: true,
    verification_token: null,
    verification_token_expires: null,
    reset_token_hash: null,
    reset_token_expires: null,
    refresh_token_hash: null,
    two_factor_secret: null,
    two_factor_enabled: false,
    account_active: true,
    mobile_verified: true,
    is_banned: false,
    session_version: 1,
  });
  console.log(`[Admin Bootstrap] Created the initial super-admin account: ${email}`);
}

import crypto from 'crypto';

// .env.example is the canonical application configuration.
// APP_ENV=local maps to Node's development mode; production remains explicit.
export const APP_ENV = process.env.APP_ENV || process.env.NODE_ENV || 'local';
export const NODE_ENV = APP_ENV === 'local' ? 'development' : APP_ENV;
export const APP_DEBUG = ['1', 'true', 'yes', 'on'].includes(
  String(process.env.APP_DEBUG ?? (NODE_ENV !== 'production')).toLowerCase()
);
export const APP_LOCALE = process.env.APP_LOCALE || 'en';
export const LOG_CHANNEL = process.env.LOG_CHANNEL || 'stack';
export const LOG_LEVEL = process.env.LOG_LEVEL || 'debug';
export const APP_KEY = process.env.APP_KEY || '';

const isProduction = NODE_ENV === 'production';
// JWT_SECRET is the single canonical signing secret. Derive independent keys
// for access and refresh tokens so compromising one token type does not expose
// the other signing key. Legacy variables remain supported during migration.
const jwtSecret = process.env.JWT_SECRET || process.env.JWT_ACCESS_SECRET;
const accessSecret = process.env.JWT_SECRET
  ? crypto.createHmac('sha256', process.env.JWT_SECRET).update('armarket:jwt:access:v1').digest('hex')
  : process.env.JWT_ACCESS_SECRET;
const refreshSecret = process.env.JWT_REFRESH_SECRET || (jwtSecret
  ? crypto.createHmac('sha256', process.env.JWT_SECRET || jwtSecret).update('armarket:jwt:refresh:v1').digest('hex')
  : undefined);

if (isProduction && (!jwtSecret || jwtSecret.length < 32 || !accessSecret || !refreshSecret)) {
  throw new Error('JWT_SECRET must be configured with at least 32 characters in production.');
}

export const JWT_ACCESS_SECRET = accessSecret || crypto.randomBytes(48).toString('hex');
export const JWT_REFRESH_SECRET = refreshSecret || crypto.randomBytes(48).toString('hex');
export const CSRF_SECRET = process.env.CSRF_SECRET ||
  (APP_KEY ? crypto.createHmac('sha256', APP_KEY).update('armarket:csrf:v1').digest('hex') : crypto.randomBytes(32).toString('hex'));

export const ACCESS_TOKEN_EXPIRY = '15m'; // 15 minutes short-lived
export const REFRESH_TOKEN_EXPIRY = '7d';  // 7 days long-lived

export const PORT = Number(process.env.APP_PORT || process.env.PORT) || 3000;
export const APP_URL = process.env.APP_URL || process.env.RENDER_EXTERNAL_URL || `http://localhost:${PORT}`;
export const FRONTEND_URL = process.env.VITE_SITE_URL || process.env.WEB_URL || process.env.FRONTEND_URL || APP_URL;
export const SUPPORT_EMAIL = process.env.SUPPORT_EMAIL || 'support@armarketbd.com';
export const PLATFORM_NAME = process.env.APP_NAME || process.env.PLATFORM_NAME || 'AR Market BD';

// Centralized Communication & OTP Configuration
export const SMS_ENABLED_DEFAULT = String(process.env.SMS_ENABLED || 'false').toLowerCase() === 'true';
export const SMS_DEFAULT_PROVIDER = process.env.SMS_DEFAULT_PROVIDER || 'ssl_wireless';
/** Lets isolated tests point Paperfly at localhost; production requires an explicit CI-only E2E opt-in. */
export const INTEGRATION_SANDBOX = process.env.INTEGRATION_SANDBOX === 'true' && (
  NODE_ENV !== 'production' || (process.env.CI === 'true' && process.env.E2E_ALLOW_LOCAL_SANDBOX === 'true')
);

// Admins are alerted when the MiMSMS balance falls below this amount.
export const SMS_LOW_BALANCE_ALERT = Math.max(0, Number(process.env.SMS_LOW_BALANCE_ALERT ?? 200) || 0);
export const EMAIL_ENABLED_DEFAULT = String(process.env.EMAIL_ENABLED || 'false').toLowerCase() === 'true';
export const EMAIL_DEFAULT_PROVIDER = process.env.EMAIL_DEFAULT_PROVIDER || 'custom_smtp';

export const OTP_LENGTH = Math.max(6, Math.min(8, Number(process.env.OTP_LENGTH) || 6));
export const OTP_EXPIRY_MINUTES = Math.max(1, Number(process.env.OTP_EXPIRY_MINUTES) || 15);
export const OTP_MAX_ATTEMPTS = Math.max(1, Number(process.env.OTP_MAX_ATTEMPTS) || 5);
export const OTP_RESEND_COOLDOWN_SECONDS = Math.max(10, Number(process.env.OTP_RESEND_COOLDOWN_SECONDS) || 60);
export const OTP_MAX_RESEND = Math.max(1, Number(process.env.OTP_MAX_RESEND) || 5);
export const NOTIFICATION_QUEUE_ENABLED = String(process.env.NOTIFICATION_QUEUE_ENABLED ?? 'true').toLowerCase() !== 'false';

// Secure same-site cookie defaults for browser sessions
export const getCookieOptions = (req: any, isLongLived: boolean = false) => {
  const isHttps = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https' || NODE_ENV === 'production');
  return {
    httpOnly: true, // Prevents access from client-side JavaScript (mitigates XSS)
    secure: isHttps,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: isLongLived ? 7 * 24 * 60 * 60 * 1000 : 15 * 60 * 1000, // 7 days or 15 mins
  };
};

export const getCsrfCookieOptions = (req: any) => {
  const isHttps = Boolean(req.secure || req.headers['x-forwarded-proto'] === 'https' || NODE_ENV === 'production');
  return {
    httpOnly: false, // Accessible to client-side JS so client can send in X-CSRF-Token header
    secure: isHttps,
    sameSite: 'lax' as const,
    path: '/',
    maxAge: 24 * 60 * 60 * 1000, // 24 hours
  };
};

import crypto from 'crypto';
import { APP_KEY, JWT_ACCESS_SECRET, NODE_ENV } from '../../config/app';

const ALGORITHM = 'aes-256-gcm';
const ENCRYPTED_PREFIX = 'enc:v1:';

let ephemeralRuntimeKey: Buffer | null = null;
let ephemeralOtpSecret: Buffer | null = null;

/** A credential cannot be saved, because it would be unreadable after a restart. */
export class EncryptionKeyError extends Error {
  constructor() {
    super('Set a permanent APP_KEY on the server before saving credentials.');
  }
}

/** 64 hex characters are used as the key itself. Anything else is hashed. */
export function deriveKey(rawKey: string): Buffer {
  const raw = rawKey.trim();
  return /^[0-9a-fA-F]{64}$/.test(raw) ? Buffer.from(raw, 'hex') : crypto.createHash('sha256').update(raw, 'utf8').digest();
}

function resolveEncryptionKey(): Buffer {
  if (APP_KEY.trim()) return deriveKey(APP_KEY);
  if (NODE_ENV === 'production') throw new EncryptionKeyError();
  // Local development and tests only: works until the process ends.
  return (ephemeralRuntimeKey ??= crypto.randomBytes(32));
}

function resolveOtpHmacKey(): Buffer {
  const raw = (APP_KEY || JWT_ACCESS_SECRET || process.env.JWT_SECRET || '').trim();
  if (raw) {
    return crypto.createHash('sha256').update(`otp-hmac:${raw}`, 'utf8').digest();
  }
  if (!ephemeralOtpSecret) {
    ephemeralOtpSecret = crypto.randomBytes(32);
  }
  return ephemeralOtpSecret;
}

/** AES-256-GCM with a random 96-bit IV and an authentication tag. */
export function sealSecret(plain: string, key: Buffer): string {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plain, 'utf8'), cipher.final()]);
  return `${ENCRYPTED_PREFIX}${iv.toString('hex')}:${cipher.getAuthTag().toString('hex')}:${encrypted.toString('hex')}`;
}

/** Returns null when the value was changed, was encrypted with another key, or is not encrypted. */
export function openSecret(stored: string | null | undefined, key: Buffer): string | null {
  const raw = typeof stored === 'string' ? stored.trim() : '';
  const parts = raw.slice(ENCRYPTED_PREFIX.length).split(':');
  if (!raw.startsWith(ENCRYPTED_PREFIX) || parts.length !== 3) return null;
  try {
    const [iv, authTag, encrypted] = parts.map((part) => Buffer.from(part, 'hex'));
    const decipher = crypto.createDecipheriv(ALGORITHM, key, iv, { authTagLength: 16 });
    decipher.setAuthTag(authTag);
    return Buffer.concat([decipher.update(encrypted), decipher.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** Encrypts a credential with APP_KEY. Returns an empty string for empty input. */
export function encryptSecret(plainText: string | null | undefined): string {
  const val = typeof plainText === 'string' ? plainText.trim() : '';
  return val ? sealSecret(val, resolveEncryptionKey()) : '';
}

/** Decrypts a value from encryptSecret(). Returns an empty string when APP_KEY cannot read it. */
export function decryptSecret(stored: string | null | undefined): string {
  if (!isEncryptedSecret(stored)) return '';
  try {
    return openSecret(stored, resolveEncryptionKey()) ?? '';
  } catch {
    return '';
  }
}

export function isEncryptedSecret(stored: string | null | undefined): boolean {
  return typeof stored === 'string' && stored.startsWith(ENCRYPTED_PREFIX);
}

/**
 * Masks secrets for UI indicators so raw credentials never leave the backend.
 */
export function maskSecretPreview(storedOrPlain: string | null | undefined): string {
  if (!storedOrPlain) return '';
  const plain = isEncryptedSecret(storedOrPlain) ? decryptSecret(storedOrPlain) : String(storedOrPlain);
  if (!plain) return '••••••••';
  if (plain.length <= 4) return '••••';
  return `${'•'.repeat(Math.min(10, Math.max(4, plain.length - 4)))}${plain.slice(-4)}`;
}

/**
 * Computes salted HMAC-SHA256 hash for OTPs and single-use reset tokens.
 */
export function hashOtpValue(otp: string, phoneNormalized: string, purpose: string, salt: string): string {
  const payload = `${purpose}:${phoneNormalized}:${salt}:${otp}`;
  return crypto.createHmac('sha256', resolveOtpHmacKey()).update(payload, 'utf8').digest('hex');
}

export function hashSingleUseToken(rawToken: string): string {
  return crypto.createHmac('sha256', resolveOtpHmacKey()).update(`token:${rawToken}`, 'utf8').digest('hex');
}

export function constantTimeEqual(a: string, b: string): boolean {
  const bufA = Buffer.from(a || '', 'utf8');
  const bufB = Buffer.from(b || '', 'utf8');
  if (bufA.length !== bufB.length || bufA.length === 0) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

export function maskPhoneNumber(phone: string): string {
  const clean = String(phone || '').trim();
  if (!clean) return '***';
  const digits = clean.replace(/\D/g, '');
  if (digits.length <= 6) return '***';
  const prefix = clean.startsWith('+') ? `+${digits.slice(0, 5)}` : digits.slice(0, 3);
  const suffix = digits.slice(-3);
  return `${prefix}••••${suffix}`;
}

export function maskEmailAddress(email: string): string {
  const clean = String(email || '').trim().toLowerCase();
  const atIdx = clean.indexOf('@');
  if (atIdx <= 0) return '***';
  const local = clean.slice(0, atIdx);
  const domain = clean.slice(atIdx + 1);
  const visibleLocal = local.length <= 2 ? local[0] : local.slice(0, 2);
  return `${visibleLocal}***@${domain}`;
}

export function scrubSensitiveText(input: unknown, extraSecrets: string[] = []): string {
  let msg = typeof input === 'string' ? input : input instanceof Error ? input.message : String(input || '');
  msg = msg
    .replace(/\b(Bearer\s+)[A-Za-z0-9\-._~+/]+=*/gi, '$1[REDACTED]')
    .replace(/\b(api[_-]?key|api[_-]?secret|password|pass|token|secret)=([^&\s]+)/gi, '$1=[REDACTED]');
  for (const s of extraSecrets) {
    const trimmed = String(s || '').trim();
    if (trimmed.length >= 4) {
      msg = msg.split(trimmed).join('[REDACTED]');
    }
  }
  return msg.slice(0, 600);
}

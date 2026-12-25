import crypto from 'crypto';
import { APP_KEY, JWT_ACCESS_SECRET, NODE_ENV } from '../../config/app';

const ALGORITHM = 'aes-256-gcm';
const ENCRYPTED_PREFIX = 'enc:v1:';

let ephemeralRuntimeKey: Buffer | null = null;
let ephemeralOtpSecret: Buffer | null = null;

function resolveEncryptionKey(): Buffer {
  const raw = (APP_KEY || process.env.APP_ENCRYPTION_KEY || '').trim();
  if (raw) {
    if (/^[0-9a-fA-F]{64}$/.test(raw)) {
      return Buffer.from(raw, 'hex');
    }
    return crypto.createHash('sha256').update(raw, 'utf8').digest();
  }

  if (!ephemeralRuntimeKey) {
    // Ephemeral process-local key when APP_ENCRYPTION_KEY is not configured in env (never hardcoded or stored in DB)
    ephemeralRuntimeKey = crypto.randomBytes(32);
    if (NODE_ENV === 'production') {
      console.warn(
        '[Communication Security] APP_KEY is missing in production environment. Using ephemeral in-memory key; gateway secrets will need re-saving after restart until APP_ENCRYPTION_KEY is configured.'
      );
    }
  }
  return ephemeralRuntimeKey;
}

function resolveOtpHmacKey(): Buffer {
  const raw = (APP_KEY || process.env.APP_ENCRYPTION_KEY || JWT_ACCESS_SECRET || process.env.JWT_SECRET || '').trim();
  if (raw) {
    return crypto.createHash('sha256').update(`otp-hmac:${raw}`, 'utf8').digest();
  }
  if (!ephemeralOtpSecret) {
    ephemeralOtpSecret = crypto.randomBytes(32);
  }
  return ephemeralOtpSecret;
}

/**
 * Encrypts sensitive gateway credentials with AES-256-GCM (random 96-bit IV + auth tag).
 * Returns empty string for empty input.
 */
export function encryptSecret(plainText: string | null | undefined): string {
  const val = typeof plainText === 'string' ? plainText.trim() : '';
  if (!val) return '';

  const key = resolveEncryptionKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(val, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return `${ENCRYPTED_PREFIX}${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

/**
 * Decrypts AES-256-GCM payload encrypted by encryptSecret().
 * Fails closed (returns empty string) if tampered or encrypted with an expired ephemeral key.
 */
export function decryptSecret(stored: string | null | undefined): string {
  const raw = typeof stored === 'string' ? stored.trim() : '';
  if (!raw) return '';
  if (!raw.startsWith(ENCRYPTED_PREFIX)) {
    // Never accept unencrypted secret silently in production-grade storage
    return '';
  }

  const parts = raw.slice(ENCRYPTED_PREFIX.length).split(':');
  if (parts.length !== 3) return '';

  try {
    const [ivHex, tagHex, dataHex] = parts;
    const iv = Buffer.from(ivHex, 'hex');
    const authTag = Buffer.from(tagHex, 'hex');
    const encrypted = Buffer.from(dataHex, 'hex');

    const decipher = crypto.createDecipheriv(ALGORITHM, resolveEncryptionKey(), iv);
    decipher.setAuthTag(authTag);
    const decrypted = Buffer.concat([decipher.update(encrypted), decipher.final()]);
    return decrypted.toString('utf8');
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

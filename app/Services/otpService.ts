import crypto from 'crypto';
import { database } from '../../database/drizzle';
import {
  OTP_EXPIRY_MINUTES,
  OTP_LENGTH,
  OTP_MAX_ATTEMPTS,
  OTP_MAX_RESEND,
  OTP_RESEND_COOLDOWN_SECONDS,
} from '../../config/app';
import {
  constantTimeEqual,
  hashOtpValue,
  hashSingleUseToken,
  maskPhoneNumber,
} from './cryptoService';
import { isValidBangladeshMobile, normalizeMobileNumber, smsService } from './smsService';

export type OtpPurpose = 'registration' | 'password_reset';

export interface IssueOtpResult {
  success: boolean;
  statusCode: number;
  phone?: string;
  phoneMasked?: string;
  expiresInMinutes?: number;
  cooldownSeconds?: number;
  resendCount?: number;
  retryAfterSeconds?: number;
  sandbox?: boolean;
  error?: string;
}

export interface VerifyOtpResult {
  success: boolean;
  statusCode: number;
  userId?: string | null;
  phoneNormalized?: string;
  resetToken?: string;
  remainingAttempts?: number;
  retryAfterSeconds?: number;
  error?: string;
}

interface OtpRow {
  id: string;
  user_id: string | null;
  phone_normalized: string;
  purpose: OtpPurpose;
  otp_salt: string;
  otp_hash: string;
  attempts: number;
  resend_count: number;
  last_sent_at: string;
  expires_at: string;
  consumed_at: string | null;
  blocked_until: string | null;
  reset_token_hash: string | null;
  reset_token_expires_at: string | null;
  reset_token_consumed_at: string | null;
  ip_address: string | null;
  created_at: string;
  updated_at: string;
}

function generateNumericOtp(length: number): string {
  const digits = Math.max(6, Math.min(8, length));
  const min = Math.pow(10, digits - 1);
  const max = Math.pow(10, digits);
  return String(crypto.randomInt(min, max));
}

function buildOtpMessage(purpose: OtpPurpose, otp: string): string {
  if (purpose === 'registration') {
    return (
      `Welcome to AR Market BD! Your verification code: ${otp}\n\n` +
      `Valid for ${OTP_EXPIRY_MINUTES} minutes.\n\n` +
      `For security, do not share this code.`
    );
  }
  return (
    `AR Market BD Password Reset Code: ${otp}\n\n` +
    `Valid for ${OTP_EXPIRY_MINUTES} minutes.\n\n` +
    `For security, do not share this code.`
  );
}

export const otpService = {
  /**
   * Generates a CSPRNG 6-digit OTP, stores only its salted HMAC-SHA256 hash,
   * and dispatches it via the centralized SMS service. Fails honestly if SMS fails.
   */
  async issueOtp(params: {
    phone: string;
    purpose: OtpPurpose;
    userId?: string | null;
    ipAddress?: string | null;
    isResend?: boolean;
  }): Promise<IssueOtpResult> {
    const phoneNormalized = normalizeMobileNumber(params.phone);
    if (!phoneNormalized || (!isValidBangladeshMobile(phoneNormalized) && !/^\+\d{10,15}$/.test(phoneNormalized))) {
      return {
        success: false,
        statusCode: 400,
        error: 'Please enter a valid mobile number (e.g. +8801712345678).',
      };
    }

    const nowMs = Date.now();
    const nowIso = new Date(nowMs).toISOString();

    const latest = await database
      .prepare(
        `SELECT * FROM otp_verifications
         WHERE phone_normalized = ? AND purpose = ?
         ORDER BY created_at DESC LIMIT 1`
      )
      .get(phoneNormalized, params.purpose) as OtpRow | undefined;

    if (latest?.blocked_until && new Date(latest.blocked_until).getTime() > nowMs) {
      const retryAfterSeconds = Math.ceil((new Date(latest.blocked_until).getTime() - nowMs) / 1000);
      return {
        success: false,
        statusCode: 429,
        retryAfterSeconds,
        error: 'Too many failed verification attempts. Please wait 15 minutes before requesting another OTP.',
      };
    }

    let nextResendCount = 0;
    if (latest && !latest.consumed_at) {
      const elapsedSec = (nowMs - new Date(latest.last_sent_at).getTime()) / 1000;
      const isWithinWindow = new Date(latest.expires_at).getTime() > nowMs;

      if (isWithinWindow && elapsedSec < OTP_RESEND_COOLDOWN_SECONDS) {
        const waitSec = Math.max(1, Math.ceil(OTP_RESEND_COOLDOWN_SECONDS - elapsedSec));
        return {
          success: false,
          statusCode: 429,
          retryAfterSeconds: waitSec,
          error: `Please wait ${waitSec}s before requesting another verification code.`,
        };
      }

      if (Number(latest.resend_count || 0) >= OTP_MAX_RESEND) {
        return {
          success: false,
          statusCode: 429,
          error: `Maximum OTP resend limit (${OTP_MAX_RESEND}) reached. Please try again later.`,
        };
      }

      if (params.isResend || isWithinWindow) {
        nextResendCount = Number(latest.resend_count || 0) + 1;
      }
    } else if (latest && params.isResend) {
      // Even if previous OTP expired without consumption check, track resends within 1 hour
      const ageMs = nowMs - new Date(latest.created_at).getTime();
      if (ageMs < 60 * 60_000) {
        if (Number(latest.resend_count || 0) >= OTP_MAX_RESEND) {
          return {
            success: false,
            statusCode: 429,
            error: `Maximum OTP resend limit (${OTP_MAX_RESEND}) reached. Please try again later.`,
          };
        }
        nextResendCount = Number(latest.resend_count || 0) + 1;
      }
    }

    const otp = generateNumericOtp(OTP_LENGTH);
    const otpSalt = crypto.randomBytes(16).toString('hex');
    const otpHash = hashOtpValue(otp, phoneNormalized, params.purpose, otpSalt);
    const expiresAt = new Date(nowMs + OTP_EXPIRY_MINUTES * 60_000).toISOString();
    const id = `otp_${nowMs}_${crypto.randomBytes(4).toString('hex')}`;

    await database
      .prepare(
        `INSERT INTO otp_verifications (
          id, user_id, phone_normalized, purpose, otp_salt, otp_hash,
          attempts, resend_count, last_sent_at, expires_at,
          consumed_at, blocked_until, reset_token_hash, reset_token_expires_at, reset_token_consumed_at,
          ip_address, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, 0, ?, ?, ?, NULL, NULL, NULL, NULL, NULL, ?, ?, ?)`
      )
      .run(
        id,
        params.userId ?? latest?.user_id ?? null,
        phoneNormalized,
        params.purpose,
        otpSalt,
        otpHash,
        nextResendCount,
        nowIso,
        expiresAt,
        params.ipAddress || null,
        nowIso,
        nowIso
      );

    const smsResult = await smsService.sendSms({
      to: phoneNormalized,
      message: buildOtpMessage(params.purpose, otp),
      category: params.purpose === 'registration' ? 'otp_registration' : 'otp_password_reset',
    });

    if (!smsResult.success) {
      // Remove un-dispatched OTP record so failed delivery never creates phantom cooldown/state
      await database.prepare('DELETE FROM otp_verifications WHERE id = ?').run(id);
      return {
        success: false,
        statusCode: 503,
        // The gateway's own error is in the communication logs. Customers must not see it.
        error: 'We could not send the verification code. Please try again in a few minutes.',
      };
    }

    // Single active OTP per (phone, purpose): invalidate earlier unconsumed OTPs
    await database
      .prepare(
        `UPDATE otp_verifications
         SET consumed_at = ?, updated_at = ?
         WHERE phone_normalized = ? AND purpose = ? AND id != ? AND consumed_at IS NULL`
      )
      .run(nowIso, nowIso, phoneNormalized, params.purpose, id);

    return {
      success: true,
      statusCode: 200,
      phone: phoneNormalized,
      phoneMasked: maskPhoneNumber(phoneNormalized),
      expiresInMinutes: OTP_EXPIRY_MINUTES,
      cooldownSeconds: OTP_RESEND_COOLDOWN_SECONDS,
      resendCount: nextResendCount,
      sandbox: Boolean(smsResult.sandbox),
    };
  },

  /**
   * Verifies a user-submitted 6-digit OTP strictly bound to normalized phone and purpose.
   */
  async verifyOtp(params: {
    phone: string;
    otp: string;
    purpose: OtpPurpose;
  }): Promise<VerifyOtpResult> {
    return database.transaction(async () => {
      const phoneNormalized = normalizeMobileNumber(params.phone);
      const cleanOtp = String(params.otp || '').trim();

      if (!phoneNormalized) {
        return { success: false, statusCode: 400, error: 'Valid mobile number is required.' };
      }
      if (!new RegExp(`^\\d{${OTP_LENGTH}}$`).test(cleanOtp)) {
        return {
          success: false,
          statusCode: 400,
          error: `Please enter the ${OTP_LENGTH}-digit numeric verification code.`,
        };
      }

      const latest = await database
        .prepare(
          `SELECT * FROM otp_verifications
         WHERE phone_normalized = ? AND purpose = ? AND consumed_at IS NULL
         ORDER BY created_at DESC LIMIT 1`
        )
        .get(phoneNormalized, params.purpose) as OtpRow | undefined;

      if (!latest) {
        return {
          success: false,
          statusCode: 400,
          error: 'No active verification code found. Please request a new OTP.',
        };
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();

      if (latest.blocked_until && new Date(latest.blocked_until).getTime() > nowMs) {
        const retryAfterSeconds = Math.ceil((new Date(latest.blocked_until).getTime() - nowMs) / 1000);
        return {
          success: false,
          statusCode: 429,
          retryAfterSeconds,
          error: 'Too many failed verification attempts. This code is temporarily locked.',
        };
      }

      if (new Date(latest.expires_at).getTime() <= nowMs) {
        return {
          success: false,
          statusCode: 400,
          error: 'Verification code has expired. Please request a new OTP.',
        };
      }

      const candidateHash = hashOtpValue(cleanOtp, phoneNormalized, params.purpose, latest.otp_salt);
      const isValid = constantTimeEqual(candidateHash, latest.otp_hash);

      if (!isValid) {
        const nextAttempts = Number(latest.attempts || 0) + 1;
        const shouldLock = nextAttempts >= OTP_MAX_ATTEMPTS;
        const blockedUntil = shouldLock ? new Date(nowMs + 15 * 60_000).toISOString() : null;

        await database
          .prepare(
            `UPDATE otp_verifications
           SET attempts = ?, blocked_until = ?, updated_at = ?
           WHERE id = ?`
          )
          .run(nextAttempts, blockedUntil, nowIso, latest.id);

        if (shouldLock) {
          return {
            success: false,
            statusCode: 429,
            remainingAttempts: 0,
            retryAfterSeconds: 900,
            error: 'Maximum failed OTP attempts exceeded. Verification locked for 15 minutes.',
          };
        }

        const remaining = Math.max(0, OTP_MAX_ATTEMPTS - nextAttempts);
        return {
          success: false,
          statusCode: 400,
          remainingAttempts: remaining,
          error: `Invalid verification code. ${remaining} attempt(s) remaining.`,
        };
      }

      if (params.purpose === 'password_reset') {
        const rawResetToken = crypto.randomBytes(32).toString('hex');
        const resetTokenHash = hashSingleUseToken(rawResetToken);
        const resetTokenExpiresAt = new Date(nowMs + 15 * 60_000).toISOString();

        const updateRes = await database
          .prepare(
            `UPDATE otp_verifications
           SET consumed_at = ?, reset_token_hash = ?, reset_token_expires_at = ?, updated_at = ?
           WHERE id = ? AND consumed_at IS NULL`
          )
          .run(nowIso, resetTokenHash, resetTokenExpiresAt, nowIso, latest.id) as { changes?: number };

        if (!updateRes?.changes) {
          return {
            success: false,
            statusCode: 400,
            error: 'Verification code has already been used. Please request a new OTP.',
          };
        }

        return {
          success: true,
          statusCode: 200,
          userId: latest.user_id,
          phoneNormalized,
          resetToken: rawResetToken,
        };
      }

      const updateRes = await database
        .prepare(
          `UPDATE otp_verifications
         SET consumed_at = ?, updated_at = ?
         WHERE id = ? AND consumed_at IS NULL`
        )
        .run(nowIso, nowIso, latest.id) as { changes?: number };

      if (!updateRes?.changes) {
        return {
          success: false,
          statusCode: 400,
          error: 'Verification code has already been used. Please request a new OTP.',
        };
      }

      return {
        success: true,
        statusCode: 200,
        userId: latest.user_id,
        phoneNormalized,
      };
    });
  },

  /**
   * Atomically verifies and consumes a single-use password reset token returned after OTP verification.
   */
  async verifyAndConsumeResetToken(params: {
    phone?: string;
    resetToken: string;
  }): Promise<{ success: boolean; statusCode: number; userId?: string | null; phoneNormalized?: string; error?: string }> {
    return database.transaction(async () => {
      const cleanToken = String(params.resetToken || '').trim();
      if (!cleanToken) {
        return { success: false, statusCode: 400, error: 'Reset token is required.' };
      }

      const tokenHash = hashSingleUseToken(cleanToken);
      const row = await database
        .prepare(
          `SELECT * FROM otp_verifications
         WHERE reset_token_hash = ? AND purpose = 'password_reset'
         LIMIT 1`
        )
        .get(tokenHash) as OtpRow | undefined;

      if (!row) {
        return { success: false, statusCode: 400, error: 'Invalid or expired password reset session.' };
      }

      if (params.phone) {
        const normalized = normalizeMobileNumber(params.phone);
        if (!normalized || normalized !== row.phone_normalized) {
          return { success: false, statusCode: 400, error: 'Reset token does not match the mobile number.' };
        }
      }

      if (row.reset_token_consumed_at) {
        return { success: false, statusCode: 400, error: 'This password reset session has already been used.' };
      }

      const nowMs = Date.now();
      const nowIso = new Date(nowMs).toISOString();
      if (!row.reset_token_expires_at || new Date(row.reset_token_expires_at).getTime() <= nowMs) {
        return { success: false, statusCode: 400, error: 'Password reset session has expired. Please verify OTP again.' };
      }

      const updateRes = await database
        .prepare(
          `UPDATE otp_verifications
         SET reset_token_consumed_at = ?, updated_at = ?
         WHERE id = ? AND reset_token_consumed_at IS NULL`
        )
        .run(nowIso, nowIso, row.id) as { changes?: number };

      if (!updateRes?.changes) {
        return { success: false, statusCode: 400, error: 'This password reset session has already been used.' };
      }

      return {
        success: true,
        statusCode: 200,
        userId: row.user_id,
        phoneNormalized: row.phone_normalized,
      };
    });
  },

  async cleanupExpiredOtps(): Promise<number> {
    const cutoff = new Date(Date.now() - 24 * 60 * 60_000).toISOString();
    const res = await database
      .prepare('DELETE FROM otp_verifications WHERE expires_at < ?')
      .run(cutoff) as { changes?: number };
    return Number(res?.changes || 0);
  },
};

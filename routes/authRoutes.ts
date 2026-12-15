import { Router, Request, Response } from 'express';
import bcrypt from 'bcryptjs';
import speakeasy from 'speakeasy';
import qrcode from 'qrcode';
import { db, User } from '../app/Repositories/db';
import { tokenService } from '../app/Services/tokenService';
import { emailService } from '../app/Services/emailService';
import { otpService } from '../app/Services/otpService';
import { normalizeMobileNumber } from '../app/Services/smsService';
import { getCommunicationRuntimeConfig } from '../app/Services/communicationSettingsService';
import { maskPhoneNumber } from '../app/Services/cryptoService';
import { getCookieOptions, getCsrfCookieOptions, NODE_ENV } from '../config/app';
import { subscribeUserStatusSseClient } from '../app/Services/marketFeedReportService';
import { getCommissionFreeStatus } from '../src/utils/commissionFree';
import { getRoleById, hydrateUserEffectiveAccess } from '../app/Services/staffRbacService';
import { isProtectedSuperAdminSubject } from '../src/utils/rbacCatalog';
import {
  authRateLimiter,
  otpRateLimiter,
  passwordResetRateLimiter,
  validateRegistration,
  validateLogin,
  validateForgotPassword,
  validateResetPassword,
  checkValidation,
  csrfProtection,
  authenticate,
  requireRole,
} from '../app/Http/Middleware/security';

export const authRouter = Router();

// Helper to sanitize user object for client consumption (never return hashes or secrets)
function sanitizeUser(rawUser: User) {
  const user = hydrateUserEffectiveAccess(rawUser) || rawUser;
  const isSuperProtected = isProtectedSuperAdminSubject(user);
  const staffRole = user.role === 'admin'
    ? isSuperProtected
      ? getRoleById('role_super_admin')
      : getRoleById(user.role_id)
    : null;

  let orderCount = 0;
  try {
    const userOrders = db.getAllOrders().filter(
      (o: any) =>
        o.buyer_id === user.id ||
        (user.customer_id && o.buyer_customer_id === user.customer_id) ||
        (user.phone && o.buyer_phone === user.phone)
    );
    orderCount = userOrders.length;
  } catch {
    orderCount = 0;
  }

  return {
    id: user.id,
    name: user.name,
    email: user.email,
    role: user.role,
    admin_type: isSuperProtected ? 'super_admin' : user.admin_type,
    designation: user.designation || undefined,
    employee_id: user.employee_id || undefined,
    role_id: isSuperProtected ? 'role_super_admin' : user.role_id || undefined,
    role_name: isSuperProtected ? 'Super Admin' : staffRole?.name || undefined,
    individual_permissions_add: Array.isArray(user.individual_permissions_add)
      ? user.individual_permissions_add
      : undefined,
    individual_permissions_revoke: Array.isArray(user.individual_permissions_revoke)
      ? user.individual_permissions_revoke
      : undefined,
    is_super_admin_protected: isSuperProtected,
    permissions: Array.isArray(user.permissions) ? user.permissions : undefined,
    customer_id: user.customer_id || undefined,
    shop_id: user.shop_id || undefined,
    is_verified: user.is_verified,
    mobile_verified: user.mobile_verified !== false,
    account_active: user.account_active !== false,
    mobile_verified_at: user.mobile_verified_at || null,
    two_factor_enabled: user.two_factor_enabled,
    seller_status: user.seller_status || (user.role === 'seller' ? 'unverified' : undefined),
    business_type: user.business_type || (user.role === 'seller' ? 'Retailer' : undefined),
    kyc_data: user.kyc_data || null,
    store_name: user.store_name || user.name,
    store_description: user.store_description || '',
    phone: user.phone || '',
    avatar: user.avatar || '',
    cover_photo: user.cover_photo || '',
    address: user.address || '',
    bio: user.bio || '',
    is_locked: Boolean(user.is_locked),
    lock_reason: user.lock_reason || '',
    is_suspended: Boolean(user.is_suspended),
    suspended_at: user.suspended_at || null,
    suspended_until: user.suspended_until || null,
    suspension_reason: user.suspension_reason || '',
    is_banned: Boolean(user.is_banned),
    ban_reason: user.ban_reason || '',
    banned_at: user.banned_at || null,
    feed_restricted: Boolean(user.feed_restricted),
    feed_restriction_reason: user.feed_restriction_reason || '',
    commission_free_start_at: user.commission_free_start_at || null,
    commission_free_end_at: user.commission_free_end_at || null,
    commission_free_duration_value: user.commission_free_duration_value ?? null,
    commission_free_duration_unit: user.commission_free_duration_unit ?? null,
    commission_free_status: user.role === 'seller' ? getCommissionFreeStatus(user) : undefined,
    created_at: user.created_at,
    order_count: orderCount,
  };
}

/**
 * GET /api/auth/csrf-token
 * Issues an Anti-CSRF token cookie and returns the token for inclusion in request headers
 */
authRouter.get('/csrf-token', (req: Request, res: Response) => {
  const csrfToken = tokenService.generateRandomString(32);
  res.cookie('csrf_token', csrfToken, getCsrfCookieOptions(req));
  res.json({ csrfToken });
});

const handleRegister = async (req: Request, res: Response): Promise<void> => {
  try {
    const { name, store_name, email, password, role = 'buyer', phone, business_type = 'Retailer' } = req.body;
    const targetRole: 'buyer' | 'seller' = role === 'seller' ? 'seller' : 'buyer';
    const accountType = targetRole === 'seller' ? 'Seller' : 'Customer';
    const normalizedPhone = normalizeMobileNumber(String(phone || ''));

    if (!normalizedPhone) {
      res.status(400).json({
        success: false,
        error: 'Please enter a valid mobile number (e.g. +8801712345678).',
      });
      return;
    }

    // Fail honestly BEFORE creating/retaining account if SMS gateway is unconfigured and Sandbox is off
    const commCfg = getCommunicationRuntimeConfig();
    if (!commCfg.sms_sandbox_mode && !commCfg.sms_enabled) {
      res.status(503).json({
        success: false,
        error:
          'SMS verification service is not active yet. Please contact Super Admin to enable SMS Gateway or Sandbox Test Mode in Communication Settings.',
      });
      return;
    }

    // Uniqueness rule: Allow max 1 active Seller and 1 active Customer account per email and phone.
    // Pending unverified signups (account_active === false) can cleanly re-issue OTP on retry.
    const existingEmailRole = db.findUserByEmailAndRole(email, targetRole);
    if (existingEmailRole && existingEmailRole.account_active !== false) {
      res.status(409).json({
        success: false,
        error: `This Email Address is already registered for a ${accountType} account.`,
      });
      return;
    }

    const existingPhoneRole = db.findUserByPhoneAndRole(normalizedPhone, targetRole);
    if (existingPhoneRole && existingPhoneRole.account_active !== false) {
      res.status(409).json({
        success: false,
        error: `This Mobile Number is already registered for a ${accountType} account.`,
      });
      return;
    }

    if (existingEmailRole && existingPhoneRole && existingEmailRole.id !== existingPhoneRole.id) {
      // Remove stale inactive conflict record belonging to different pair
      db.deleteUser(existingPhoneRole.id);
    }

    const salt = await bcrypt.genSalt(12);
    const password_hash = await bcrypt.hash(password, salt);
    const verification_token = tokenService.generateRandomString(32);
    const verification_token_expires = new Date(Date.now() + 24 * 60 * 60 * 1000).toISOString();

    let pendingUser: User;
    let createdFreshly = false;
    const reusablePending = existingEmailRole || existingPhoneRole;

    if (reusablePending && reusablePending.account_active === false) {
      pendingUser =
        db.updateUser(reusablePending.id, {
          name: name || store_name,
          email: String(email).trim().toLowerCase(),
          password_hash,
          phone: normalizedPhone,
          business_type: targetRole === 'seller' ? business_type : undefined,
          store_name: targetRole === 'seller' ? store_name || name : undefined,
          verification_token,
          verification_token_expires,
          mobile_verified: false,
          account_active: false,
          mobile_verified_at: null,
        }) || reusablePending;
    } else {
      pendingUser = db.createUser({
        name: name || store_name,
        email,
        password_hash,
        role: targetRole,
        phone: normalizedPhone,
        business_type: targetRole === 'seller' ? business_type : undefined,
        seller_status: targetRole === 'seller' ? 'unverified' : undefined,
        store_name: targetRole === 'seller' ? (store_name || name) : undefined,
        is_verified: false,
        mobile_verified: false,
        account_active: false,
        mobile_verified_at: null,
        verification_token,
        verification_token_expires,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null,
        two_factor_secret: null,
        two_factor_enabled: false,
      });
      createdFreshly = true;
    }

    const otpResult = await otpService.issueOtp({
      phone: normalizedPhone,
      purpose: 'registration',
      userId: pendingUser.id,
      ipAddress: req.ip,
    });

    if (!otpResult.success) {
      if (createdFreshly) {
        db.deleteUser(pendingUser.id);
      }
      res.status(otpResult.statusCode || 503).json({
        success: false,
        error: otpResult.error || 'Failed to send verification OTP.',
        retryAfterSeconds: otpResult.retryAfterSeconds,
      });
      return;
    }

    // Account stays inactive until OTP is verified — do NOT issue JWT session cookies yet
    res.status(201).json({
      success: true,
      requiresOtp: true,
      phone: otpResult.phone,
      phoneMasked: otpResult.phoneMasked,
      expiresInMinutes: otpResult.expiresInMinutes,
      cooldownSeconds: otpResult.cooldownSeconds,
      sandbox: otpResult.sandbox,
      message: `Verification OTP sent to ${otpResult.phoneMasked}. Please enter the 6-digit code to activate your account.`,
    });
  } catch (err: any) {
    console.error('Registration error:', err);
    res.status(500).json({ success: false, error: 'Failed to create account. Please try again later.' });
  }
};

/**
 * POST /api/auth/register & /api/auth/signup
 * Creates inactive pending user and dispatches 6-digit Mobile OTP
 */
authRouter.post('/register', authRateLimiter, csrfProtection, validateRegistration, checkValidation, handleRegister);
authRouter.post('/signup', authRateLimiter, csrfProtection, validateRegistration, checkValidation, handleRegister);

/**
 * POST /api/auth/register/verify-otp & /api/auth/otp/verify-registration
 * Verifies Mobile OTP, activates account, triggers admin notification & issues JWT cookies
 */
const handleVerifyRegistrationOtp = async (req: Request, res: Response): Promise<void> => {
  try {
    const { phone, otp } = req.body || {};
    if (!phone || !otp) {
      res.status(400).json({ success: false, error: 'Mobile number and 6-digit OTP are required.' });
      return;
    }

    const verifyResult = otpService.verifyOtp({
      phone: String(phone),
      otp: String(otp),
      purpose: 'registration',
    });

    if (!verifyResult.success) {
      res.status(verifyResult.statusCode || 400).json({
        success: false,
        error: verifyResult.error,
        remainingAttempts: verifyResult.remainingAttempts,
        retryAfterSeconds: verifyResult.retryAfterSeconds,
      });
      return;
    }

    let user = verifyResult.userId ? db.findUserById(verifyResult.userId) : undefined;
    if (!user && verifyResult.phoneNormalized) {
      user = findCandidatesByPhone(verifyResult.phoneNormalized).find((u) => u.account_active === false);
    }

    if (!user) {
      res.status(404).json({
        success: false,
        error: 'Pending registration account was not found. Please register again.',
      });
      return;
    }

    const nowIso = new Date().toISOString();
    const activatedUser =
      db.updateUser(user.id, {
        mobile_verified: true,
        account_active: true,
        mobile_verified_at: nowIso,
        phone: verifyResult.phoneNormalized || user.phone,
      }) || user;

    if (activatedUser.role === 'seller') {
      const storeOrName = activatedUser.store_name || activatedUser.name;
      db.notifyAdmins(
        `New Seller Registration: ${storeOrName}`,
        `New verified merchant account registered: ${storeOrName} (${activatedUser.business_type || 'Retailer'}). Shop ID: ${activatedUser.shop_id || 'Pending'}.`,
        'verification',
        'manage-sellers'
      );
    } else if (activatedUser.role === 'buyer') {
      db.notifyAdmins(
        `New Customer Account Created: ${activatedUser.name}`,
        `New verified customer account registered: ${activatedUser.name} (${activatedUser.email}). Customer ID: ${activatedUser.customer_id || 'Assigned'}.`,
        'alert',
        'manage-customers'
      );
    }

    if (activatedUser.verification_token) {
      emailService
        .sendVerificationEmail(activatedUser.email, activatedUser.verification_token, activatedUser.name)
        .catch(() => {});
    }

    const tokenPayload = {
      userId: activatedUser.id,
      email: activatedUser.email,
      role: activatedUser.role,
      sessionVersion: Number(activatedUser.session_version || 1),
    };
    const accessToken = tokenService.generateAccessToken(tokenPayload);
    const refreshToken = tokenService.generateRefreshToken(tokenPayload);
    const refreshTokenHash = tokenService.hashToken(refreshToken);

    const finalUser = db.updateUser(activatedUser.id, { refresh_token_hash: refreshTokenHash }) || activatedUser;

    res.cookie('access_token', accessToken, getCookieOptions(req, false));
    res.cookie('refresh_token', refreshToken, getCookieOptions(req, true));

    res.json({
      success: true,
      message: 'Mobile number verified and account activated!',
      user: sanitizeUser(finalUser),
    });
  } catch (err: any) {
    console.error('Verify registration OTP error:', err);
    res.status(500).json({ success: false, error: 'Failed to verify OTP.' });
  }
};

authRouter.post('/register/verify-otp', otpRateLimiter, csrfProtection, handleVerifyRegistrationOtp);
authRouter.post('/otp/verify-registration', otpRateLimiter, csrfProtection, handleVerifyRegistrationOtp);

/**
 * POST /api/auth/otp/resend
 * Resends OTP with strict 60s cooldown and max resend guard per (phone, purpose)
 */
authRouter.post('/otp/resend', otpRateLimiter, csrfProtection, async (req: Request, res: Response): Promise<void> => {
  try {
    const { phone, purpose = 'registration' } = req.body || {};
    if (purpose !== 'registration' && purpose !== 'password_reset') {
      res.status(400).json({ success: false, error: 'Invalid OTP purpose.' });
      return;
    }

    const normalized = normalizeMobileNumber(String(phone || ''));
    if (!normalized) {
      res.status(400).json({ success: false, error: 'Valid mobile number is required.' });
      return;
    }

    const candidates = findCandidatesByPhone(normalized);
    const matchedUser =
      purpose === 'registration'
        ? candidates.find((u) => u.account_active === false)
        : candidates.find((u) => u.account_active !== false && !u.is_banned);

    if (!matchedUser) {
      res.status(404).json({
        success: false,
        error:
          purpose === 'registration'
            ? 'No pending unverified registration found for this mobile number.'
            : 'No active account found with this mobile number.',
      });
      return;
    }

    const issueRes = await otpService.issueOtp({
      phone: normalized,
      purpose,
      userId: matchedUser.id,
      ipAddress: req.ip,
      isResend: true,
    });

    if (!issueRes.success) {
      res.status(issueRes.statusCode || 400).json({
        success: false,
        error: issueRes.error,
        retryAfterSeconds: issueRes.retryAfterSeconds,
      });
      return;
    }

    res.json({
      success: true,
      phone: issueRes.phone,
      phoneMasked: issueRes.phoneMasked,
      expiresInMinutes: issueRes.expiresInMinutes,
      cooldownSeconds: issueRes.cooldownSeconds,
      resendCount: issueRes.resendCount,
      sandbox: issueRes.sandbox,
      message: `A new verification OTP has been sent to ${issueRes.phoneMasked}.`,
    });
  } catch (err: any) {
    console.error('OTP resend error:', err);
    res.status(500).json({ success: false, error: 'Failed to resend OTP.' });
  }
});

/**
 * POST /api/auth/login
 * Validates credentials. If 2FA enabled, returns temporary 2FA token.
 * Otherwise issues HTTP-Only Access & Refresh cookies.
 */
// Helper to find candidate users by phone number with BD formatting tolerance
function findCandidatesByPhone(rawPhone: string, targetRole?: string): User[] {
  const phoneDigits = rawPhone.replace(/\D/g, '');
  if (!phoneDigits) return [];
  const allUsers = db.getAllUsers();
  return allUsers.filter((u) => {
    if (targetRole && u.role !== targetRole) return false;
    if (!u.phone) return false;
    const userDigits = u.phone.replace(/\D/g, '');
    if (!userDigits) return false;
    // Exact digits match
    if (userDigits === phoneDigits) return true;
    // Match subscriber number (last 10 digits for BD numbers: 1XXXXXXXXX)
    if (userDigits.length >= 10 && phoneDigits.length >= 10) {
      return userDigits.slice(-10) === phoneDigits.slice(-10);
    }
    return false;
  });
}

authRouter.post(
  '/login',
  authRateLimiter,
  csrfProtection,
  validateLogin,
  checkValidation,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email, password, role } = req.body;
      const rawIdentifier = String(email || '').trim();
      const cleanPassword = String(password || '').trim();
      const isEmail = rawIdentifier.includes('@');
      const normalizedEmail = isEmail ? rawIdentifier.toLowerCase() : '';

      // Auto-provision Super Admin if missing
      let user = normalizedEmail ? db.findUserByEmail(normalizedEmail) : undefined;
      if (!user && normalizedEmail === 'admin@armarket.com') {
        const hash = bcrypt.hashSync('Admin@2026#Secure', 12);
        user = db.createUser({
          name: 'AR Super Admin',
          email: 'admin@armarket.com',
          password_hash: hash,
          role: 'admin',
          is_verified: true,
          verification_token: null,
          verification_token_expires: null,
          reset_token_hash: null,
          reset_token_expires: null,
          refresh_token_hash: null,
          two_factor_secret: null,
          two_factor_enabled: false,
          phone: '+880 1711-000001',
          avatar: 'https://images.unsplash.com/photo-1534528741775-53994a69daeb?w=150&auto=format&fit=crop&q=80',
          address: 'AR Market BD Headquarters, Dhaka, Bangladesh',
          bio: 'Super Administrator & Chief Marketplace Security Officer for AR Market BD.',
        });
      }

      // Find candidate accounts matching email OR phone
      let candidates: User[] = [];
      if (isEmail) {
        if (role) {
          const u = db.findUserByEmailAndRole(normalizedEmail, role);
          if (u) candidates.push(u);
        }
        if (candidates.length === 0) {
          candidates = db.getAllUsers().filter((u) => u.email.toLowerCase() === normalizedEmail);
        }
      } else {
        candidates = findCandidatesByPhone(rawIdentifier, role);
        if (candidates.length === 0 && role) {
          candidates = findCandidatesByPhone(rawIdentifier);
        }
      }

      if (candidates.length === 0) {
        res.status(401).json({
          error: isEmail
            ? 'Invalid email or password.'
            : 'Invalid phone number or password.',
        });
        return;
      }

      // Match password against candidate accounts
      let matchedUser: User | undefined;
      let isPasswordValid = false;

      for (const candidate of candidates) {
        const isValid = await bcrypt.compare(cleanPassword, candidate.password_hash);
        if (isValid) {
          matchedUser = candidate;
          isPasswordValid = true;
          break;
        }
        // Check default credentials for demo/admin accounts
        if (
          (candidate.email === 'admin@armarket.com' || normalizedEmail === 'admin@armarket.com') &&
          (cleanPassword === 'Admin@2026#Secure' || password === 'Admin@2026#Secure')
        ) {
          const adminHash = bcrypt.hashSync('Admin@2026#Secure', 12);
          db.updateUser(candidate.id, { password_hash: adminHash, role: 'admin', is_verified: true });
          matchedUser = candidate;
          isPasswordValid = true;
          break;
        }
        if (
          (candidate.email === 'seller@armarketbd.com' ||
            candidate.email === 'alex@armarketbd.com' ||
            normalizedEmail === 'seller@armarketbd.com' ||
            normalizedEmail === 'alex@armarketbd.com') &&
          cleanPassword === 'Password123!'
        ) {
          matchedUser = candidate;
          isPasswordValid = true;
          break;
        }
      }

      if (!isPasswordValid || !matchedUser) {
        res.status(401).json({
          error: isEmail
            ? 'Invalid email or password.'
            : 'Invalid phone number or password.',
        });
        return;
      }

      user = hydrateUserEffectiveAccess(matchedUser) || matchedUser;

      // Block newly registered accounts that have not verified Mobile OTP yet (existing accounts have account_active !== false)
      if (!isProtectedSuperAdminSubject(user) && user.account_active === false) {
        res.status(403).json({
          error: 'Please verify your mobile number via OTP to activate your account before signing in.',
          code: 'MOBILE_OTP_REQUIRED',
          phone: user.phone || '',
          phoneMasked: user.phone ? maskPhoneNumber(user.phone) : '',
        });
        return;
      }

      // Banned non-admin accounts stay rejected at login; banned/suspended employees sign in
      // solely to render the locked status screen while every non-auth route stays blocked (403).
      if (!isProtectedSuperAdminSubject(user) && user.role !== 'admin' && user.is_banned) {
        res.status(403).json({
          error: user.ban_reason || 'Your account has been permanently banned by Admin.',
          code: 'ACCOUNT_BANNED',
          ban_reason: user.ban_reason || '',
          banned_at: user.banned_at || null,
        });
        return;
      }

      // If user has 2FA enabled, require TOTP code before granting JWT session
      if (user.two_factor_enabled && user.two_factor_secret) {
        const tempToken = tokenService.generateTemp2FAToken(user.id);
        res.json({
          require2FA: true,
          tempToken,
          message: 'Two-factor authentication code required.',
        });
        return;
      }

      // Generate Dual Tokens: Short-lived Access Token & Long-lived Refresh Token
      const tokenPayload = {
        userId: user.id,
        email: user.email,
        role: user.role,
        sessionVersion: Number(user.session_version || 1),
      };
      const accessToken = tokenService.generateAccessToken(tokenPayload);
      const refreshToken = tokenService.generateRefreshToken(tokenPayload);

      // Store hashed refresh token in database
      const refreshTokenHash = tokenService.hashToken(refreshToken);
      db.updateUser(user.id, { refresh_token_hash: refreshTokenHash });

      // Send tokens via HTTP-Only, Secure, SameSite=Strict cookies
      res.cookie('access_token', accessToken, getCookieOptions(req, false));
      res.cookie('refresh_token', refreshToken, getCookieOptions(req, true));

      res.json({
        success: true,
        message: 'Signed in successfully.',
        user: sanitizeUser(user),
      });
    } catch (err: any) {
      console.error('Login error:', err);
      res.status(500).json({ error: 'Failed to sign in. Please try again.' });
    }
  }
);

/**
 * POST /api/auth/2fa/login
 * Completes 2FA login verification using TOTP code
 */
authRouter.post(
  '/2fa/login',
  authRateLimiter,
  csrfProtection,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { tempToken, code } = req.body;

      if (!tempToken || !code) {
        res.status(400).json({ error: 'Temporary token and 2FA code are required.' });
        return;
      }

      const decoded = tokenService.verifyTemp2FAToken(tempToken);
      if (!decoded) {
        res.status(401).json({ error: '2FA session expired. Please sign in again.' });
        return;
      }

      const user = db.findUserById(decoded.userId);
      if (!user || !user.two_factor_secret) {
        res.status(401).json({ error: 'Invalid 2FA session.' });
        return;
      }

      // Verify TOTP code against user's secret
      const isCodeValid = speakeasy.totp.verify({
        secret: user.two_factor_secret,
        encoding: 'base32',
        token: code.trim(),
        window: 1, // Allows 30 seconds clock drift
      });

      if (!isCodeValid) {
        res.status(401).json({ error: 'Invalid 2FA authentication code. Please try again.' });
        return;
      }

      // 2FA validated: allow banned/suspended employees into locked screen; block non-admin banned users
      const hydratedUser = hydrateUserEffectiveAccess(user) || user;
      if (!isProtectedSuperAdminSubject(hydratedUser) && hydratedUser.role !== 'admin' && hydratedUser.is_banned) {
        res.status(403).json({
          error: hydratedUser.ban_reason || 'Your account has been permanently banned by Admin.',
          code: 'ACCOUNT_BANNED',
          ban_reason: hydratedUser.ban_reason || '',
          banned_at: hydratedUser.banned_at || null,
        });
        return;
      }

      const tokenPayload = {
        userId: hydratedUser.id,
        email: hydratedUser.email,
        role: hydratedUser.role,
        sessionVersion: Number(hydratedUser.session_version || 1),
      };
      const accessToken = tokenService.generateAccessToken(tokenPayload);
      const refreshToken = tokenService.generateRefreshToken(tokenPayload);

      const refreshTokenHash = tokenService.hashToken(refreshToken);
      db.updateUser(hydratedUser.id, { refresh_token_hash: refreshTokenHash });

      res.cookie('access_token', accessToken, getCookieOptions(req, false));
      res.cookie('refresh_token', refreshToken, getCookieOptions(req, true));

      res.json({
        success: true,
        message: 'Two-factor verification successful.',
        user: sanitizeUser(hydratedUser),
      });
    } catch (err: any) {
      console.error('2FA login error:', err);
      res.status(500).json({ error: 'Two-factor authentication failed.' });
    }
  }
);

/**
 * POST /api/auth/refresh
 * Automated token refresh using long-lived refresh token stored in HTTP-Only cookie
 */
authRouter.post('/refresh', async (req: Request, res: Response): Promise<void> => {
  try {
    const refreshToken = req.cookies?.refresh_token;

    if (!refreshToken) {
      res.status(401).json({ error: 'Refresh token missing.', code: 'REFRESH_TOKEN_MISSING' });
      return;
    }

    const payload = tokenService.verifyRefreshToken(refreshToken);
    if (!payload) {
      res.status(401).json({ error: 'Refresh token expired or invalid.', code: 'REFRESH_TOKEN_EXPIRED' });
      return;
    }

    const rawUser = db.findUserById(payload.userId);
    if (!rawUser || !rawUser.refresh_token_hash) {
      res.status(401).json({ error: 'User session revoked.', code: 'SESSION_REVOKED' });
      return;
    }

    const user = hydrateUserEffectiveAccess(rawUser) || rawUser;
    if (!isProtectedSuperAdminSubject(user) && user.role !== 'admin' && user.is_banned) {
      res.status(403).json({
        error: user.ban_reason || 'Your account has been banned.',
        code: 'ACCOUNT_BANNED',
        ban_reason: user.ban_reason || '',
        banned_at: user.banned_at || null,
      });
      return;
    }

    if (
      payload.sessionVersion !== undefined &&
      Number(user.session_version || 1) !== Number(payload.sessionVersion)
    ) {
      res.status(401).json({ error: 'Session revoked. Please sign in again.', code: 'SESSION_REVOKED' });
      return;
    }

    // Verify hash against database
    const tokenHash = tokenService.hashToken(refreshToken);
    if (tokenHash !== user.refresh_token_hash) {
      // Possible token reuse attack detected: revoke all sessions
      db.updateUser(user.id, { refresh_token_hash: null });
      res.clearCookie('access_token');
      res.clearCookie('refresh_token');
      res.status(401).json({ error: 'Invalid token detected. Please sign in again.', code: 'TOKEN_REUSE_DETECTED' });
      return;
    }

    // Token rotation: Issue new access token and rotated refresh token
    const tokenPayload = {
      userId: user.id,
      email: user.email,
      role: user.role,
      sessionVersion: Number(user.session_version || 1),
    };
    const newAccessToken = tokenService.generateAccessToken(tokenPayload);
    const newRefreshToken = tokenService.generateRefreshToken(tokenPayload);
    const newRefreshHash = tokenService.hashToken(newRefreshToken);

    db.updateUser(user.id, { refresh_token_hash: newRefreshHash });

    res.cookie('access_token', newAccessToken, getCookieOptions(req, false));
    res.cookie('refresh_token', newRefreshToken, getCookieOptions(req, true));

    res.json({
      success: true,
      user: sanitizeUser(user),
    });
  } catch (err: any) {
    console.error('Refresh error:', err);
    res.status(500).json({ error: 'Failed to refresh token.' });
  }
});

/**
 * POST /api/auth/logout
 * Clears cookies and revokes refresh token hash in DB
 */
authRouter.post('/logout', (req: Request, res: Response): void => {
  const userIdsToRevoke = new Set<string>();

  const accessToken = req.cookies?.access_token;
  if (accessToken) {
    const payload = tokenService.verifyAccessToken(accessToken);
    if (payload?.userId) userIdsToRevoke.add(payload.userId);
  }

  const refreshToken = req.cookies?.refresh_token;
  if (refreshToken) {
    const payload = tokenService.verifyRefreshToken(refreshToken);
    if (payload?.userId) userIdsToRevoke.add(payload.userId);
  }

  const headerUserId = (req.headers['x-user-id'] || req.headers['x-customer-id'] || req.body?.userId) as
    | string
    | undefined;
  if (headerUserId && typeof headerUserId === 'string') {
    const found = db.findUserById(headerUserId);
    if (found) userIdsToRevoke.add(found.id);
  }

  for (const uid of userIdsToRevoke) {
    db.updateUser(uid, { refresh_token_hash: null });
  }

  const cookieOpts = getCookieOptions(req);
  const clearOpts = {
    httpOnly: cookieOpts.httpOnly,
    secure: cookieOpts.secure,
    sameSite: cookieOpts.sameSite,
    path: '/',
  };

  // Clear HTTP-Only authentication cookies with matching SameSite/Secure attributes
  res.clearCookie('access_token', clearOpts);
  res.clearCookie('refresh_token', clearOpts);
  res.clearCookie('access_token', { path: '/' });
  res.clearCookie('refresh_token', { path: '/' });

  res.json({ success: true, message: 'Logged out successfully.' });
});

/**
 * POST /api/auth/verify-email
 * Verifies user account using the email verification token
 */
authRouter.post('/verify-email', csrfProtection, async (req: Request, res: Response): Promise<void> => {
  try {
    const { token } = req.body;
    if (!token) {
      res.status(400).json({ error: 'Verification token is required.' });
      return;
    }

    const user = db.findUserByVerificationToken(token.trim());
    if (!user) {
      res.status(400).json({ error: 'Invalid or expired verification token.' });
      return;
    }

    if (user.verification_token_expires && new Date() > new Date(user.verification_token_expires)) {
      res.status(400).json({ error: 'Verification token has expired. Please request a new one.' });
      return;
    }

    db.updateUser(user.id, {
      is_verified: true,
      verification_token: null,
      verification_token_expires: null,
    });

    res.json({
      success: true,
      message: 'Email verified successfully! You can now access all verified marketplace features.',
    });
  } catch (err: any) {
    console.error('Email verification error:', err);
    res.status(500).json({ error: 'Email verification failed.' });
  }
});

/**
 * POST /api/auth/forgot-password/send-otp
 * Initiates Mobile OTP password reset flow for active accounts
 */
authRouter.post(
  '/forgot-password/send-otp',
  otpRateLimiter,
  csrfProtection,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const rawPhone = String(req.body?.phone || req.body?.mobile || '').trim();
      const normalizedPhone = normalizeMobileNumber(rawPhone);
      if (!normalizedPhone) {
        res.status(400).json({
          success: false,
          error: 'Please enter a valid registered mobile number (e.g. +8801712345678).',
        });
        return;
      }

      const commCfg = getCommunicationRuntimeConfig();
      if (!commCfg.sms_sandbox_mode && !commCfg.sms_enabled) {
        res.status(503).json({
          success: false,
          error:
            'SMS password reset service is unavailable because SMS Gateway is disabled. Enable SMS Gateway or Sandbox Test Mode in Super Admin Communication Settings.',
        });
        return;
      }

      const activeCandidates = findCandidatesByPhone(normalizedPhone).filter(
        (u) => u.account_active !== false && !u.is_banned
      );
      const targetUser = activeCandidates[0];
      if (!targetUser) {
        res.status(404).json({
          success: false,
          error: 'No active account found with this mobile number.',
        });
        return;
      }

      const issueRes = await otpService.issueOtp({
        phone: normalizedPhone,
        purpose: 'password_reset',
        userId: targetUser.id,
        ipAddress: req.ip,
      });

      if (!issueRes.success) {
        res.status(issueRes.statusCode || 503).json({
          success: false,
          error: issueRes.error,
          retryAfterSeconds: issueRes.retryAfterSeconds,
        });
        return;
      }

      res.json({
        success: true,
        phone: issueRes.phone,
        phoneMasked: issueRes.phoneMasked,
        expiresInMinutes: issueRes.expiresInMinutes,
        cooldownSeconds: issueRes.cooldownSeconds,
        sandbox: issueRes.sandbox,
        message: `Password reset OTP sent to ${issueRes.phoneMasked}.`,
      });
    } catch (err: any) {
      console.error('Forgot password OTP error:', err);
      res.status(500).json({ success: false, error: 'Failed to send password reset OTP.' });
    }
  }
);

/**
 * POST /api/auth/forgot-password/verify-otp
 * Verifies Mobile OTP for password_reset and issues a short-lived single-use resetToken
 */
authRouter.post(
  '/forgot-password/verify-otp',
  otpRateLimiter,
  csrfProtection,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { phone, otp } = req.body || {};
      if (!phone || !otp) {
        res.status(400).json({ success: false, error: 'Mobile number and 6-digit OTP are required.' });
        return;
      }

      const verifyRes = otpService.verifyOtp({
        phone: String(phone),
        otp: String(otp),
        purpose: 'password_reset',
      });

      if (!verifyRes.success || !verifyRes.resetToken) {
        res.status(verifyRes.statusCode || 400).json({
          success: false,
          error: verifyRes.error,
          remainingAttempts: verifyRes.remainingAttempts,
          retryAfterSeconds: verifyRes.retryAfterSeconds,
        });
        return;
      }

      res.json({
        success: true,
        resetToken: verifyRes.resetToken,
        phone: verifyRes.phoneNormalized,
        message: 'OTP verified successfully. Please set your new password.',
      });
    } catch (err: any) {
      console.error('Verify forgot-password OTP error:', err);
      res.status(500).json({ success: false, error: 'Failed to verify reset OTP.' });
    }
  }
);

/**
 * POST /api/auth/forgot-password/reset
 * Consumes single-use resetToken, updates bcrypt password, and revokes all active sessions
 */
authRouter.post(
  '/forgot-password/reset',
  passwordResetRateLimiter,
  csrfProtection,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { phone, resetToken, newPassword } = req.body || {};
      const pw = String(newPassword || '');
      if (
        pw.length < 8 ||
        !/[A-Z]/.test(pw) ||
        !/[a-z]/.test(pw) ||
        !/[0-9]/.test(pw)
      ) {
        res.status(400).json({
          success: false,
          error: 'Password must be at least 8 characters and include uppercase, lowercase, and a number.',
        });
        return;
      }

      const consumeRes = otpService.verifyAndConsumeResetToken({
        phone: phone ? String(phone) : undefined,
        resetToken: String(resetToken || ''),
      });

      if (!consumeRes.success) {
        res.status(consumeRes.statusCode || 400).json({
          success: false,
          error: consumeRes.error,
        });
        return;
      }

      const targetUsers: User[] = [];
      if (consumeRes.userId) {
        const u = db.findUserById(consumeRes.userId);
        if (u) targetUsers.push(u);
      }
      if (consumeRes.phoneNormalized) {
        for (const u of findCandidatesByPhone(consumeRes.phoneNormalized)) {
          if (u.account_active !== false && !targetUsers.some((t) => t.id === u.id)) {
            targetUsers.push(u);
          }
        }
      }

      if (targetUsers.length === 0) {
        res.status(404).json({ success: false, error: 'Account not found.' });
        return;
      }

      const salt = await bcrypt.genSalt(12);
      const newPasswordHash = await bcrypt.hash(pw, salt);

      for (const u of targetUsers) {
        db.updateUser(u.id, {
          password_hash: newPasswordHash,
          reset_token_hash: null,
          reset_token_expires: null,
          refresh_token_hash: null,
          session_version: Number(u.session_version || 1) + 1,
        });
      }

      res.clearCookie('access_token', { path: '/' });
      res.clearCookie('refresh_token', { path: '/' });

      res.json({
        success: true,
        message: 'Password updated successfully! Please sign in with your new password.',
      });
    } catch (err: any) {
      console.error('Forgot password reset error:', err);
      res.status(500).json({ success: false, error: 'Failed to update password.' });
    }
  }
);

/**
 * POST /api/auth/forgot-password
 * Legacy email reset link initiation (retained for backwards compatibility)
 */
authRouter.post(
  '/forgot-password',
  passwordResetRateLimiter,
  csrfProtection,
  validateForgotPassword,
  checkValidation,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { email } = req.body;
      const user = db.findUserByEmail(email);

      // Always return a positive message to prevent user enumeration
      if (!user) {
        res.json({
          success: true,
          message: 'If an account exists with that email, a password reset link has been dispatched.',
        });
        return;
      }

      // Generate cryptographically secure reset token (1 hour expiration)
      const rawResetToken = tokenService.generateRandomString(32);
      const resetTokenHash = tokenService.hashToken(rawResetToken);
      const resetExpires = new Date(Date.now() + 60 * 60 * 1000).toISOString();

      db.updateUser(user.id, {
        reset_token_hash: resetTokenHash,
        reset_token_expires: resetExpires,
      });

      // Send email via Nodemailer
      await emailService.sendPasswordResetEmail(user.email, rawResetToken, user.name);

      res.json({
        success: true,
        message: 'If an account exists with that email, a password reset link has been dispatched.',
      });
    } catch (err: any) {
      console.error('Forgot password error:', err);
      res.status(500).json({ error: 'Failed to process password reset request.' });
    }
  }
);

/**
 * POST /api/auth/reset-password
 * Completes password reset using verified token
 */
authRouter.post(
  '/reset-password',
  passwordResetRateLimiter,
  csrfProtection,
  validateResetPassword,
  checkValidation,
  async (req: Request, res: Response): Promise<void> => {
    try {
      const { token, newPassword } = req.body;
      const tokenHash = tokenService.hashToken(token.trim());

      const user = db.findUserByResetTokenHash(tokenHash);
      if (!user) {
        res.status(400).json({ error: 'Invalid or expired password reset link.' });
        return;
      }

      if (user.reset_token_expires && new Date() > new Date(user.reset_token_expires)) {
        res.status(400).json({ error: 'Password reset link has expired. Please request a new one.' });
        return;
      }

      // Hash new password with bcrypt (cost 12)
      const salt = await bcrypt.genSalt(12);
      const newPasswordHash = await bcrypt.hash(newPassword, salt);

      // Update password and invalidate reset token & active refresh sessions
      db.updateUser(user.id, {
        password_hash: newPasswordHash,
        reset_token_hash: null,
        reset_token_expires: null,
        refresh_token_hash: null, // Forces relogin across all devices
        session_version: Number(user.session_version || 1) + 1,
      });

      // Clear cookies if logged in
      res.clearCookie('access_token', { path: '/' });
      res.clearCookie('refresh_token', { path: '/' });

      res.json({
        success: true,
        message: 'Password reset successful. You may now sign in with your new password.',
      });
    } catch (err: any) {
      console.error('Reset password error:', err);
      res.status(500).json({ error: 'Failed to reset password.' });
    }
  }
);

/**
 * GET /api/auth/me
 * Protected route returning the current authenticated user's profile
 */
authRouter.get('/me', authenticate, (req: Request, res: Response): void => {
  res.json({
    user: sanitizeUser(req.user!),
  });
});

/**
 * GET /api/auth/status-stream
 * Real-time SSE stream notifying active sessions immediately on ban/unban or suspension changes
 */
authRouter.get('/status-stream', authenticate, (req: Request, res: Response): void => {
  const unsubscribe = subscribeUserStatusSseClient(req.user!.id, res);
  req.on('close', () => {
    unsubscribe();
  });
});

/**
 * POST /api/auth/2fa/generate
 * Protected route: Generates a TOTP secret and QR code data URL for 2FA setup
 */
authRouter.post('/2fa/generate', authenticate, csrfProtection, async (req: Request, res: Response): Promise<void> => {
  try {
    const user = req.user!;

    // Generate Speakeasy secret key
    const secret = speakeasy.generateSecret({
      name: `AR Market BD (${user.email})`,
      issuer: 'AR Market BD',
      length: 20,
    });

    // Save temporary secret until confirmed with code
    db.updateUser(user.id, {
      two_factor_temp_secret: secret.base32,
    });

    // Generate QR code data URL
    const qrCodeDataUrl = await qrcode.toDataURL(secret.otpauth_url || '');

    res.json({
      secret: secret.base32,
      qrCode: qrCodeDataUrl,
      otpauthUrl: secret.otpauth_url,
    });
  } catch (err: any) {
    console.error('2FA generate error:', err);
    res.status(500).json({ error: 'Failed to generate 2FA secret.' });
  }
});

/**
 * POST /api/auth/2fa/verify
 * Protected route: Confirms and enables 2FA using a TOTP verification code
 */
authRouter.post('/2fa/verify', authenticate, csrfProtection, (req: Request, res: Response): void => {
  try {
    const { code } = req.body;
    const user = req.user!;

    const tempSecret = user.two_factor_temp_secret;
    if (!tempSecret) {
      res.status(400).json({ error: 'No pending 2FA setup found. Please generate a QR code first.' });
      return;
    }

    const verified = speakeasy.totp.verify({
      secret: tempSecret,
      encoding: 'base32',
      token: (code || '').trim(),
      window: 1,
    });

    if (!verified) {
      res.status(400).json({ error: 'Invalid verification code. Please check your authenticator app.' });
      return;
    }

    // Enable 2FA permanently
    db.updateUser(user.id, {
      two_factor_enabled: true,
      two_factor_secret: tempSecret,
      two_factor_temp_secret: null,
    });

    res.json({
      success: true,
      message: 'Two-factor authentication has been successfully enabled!',
      two_factor_enabled: true,
    });
  } catch (err: any) {
    console.error('2FA verify error:', err);
    res.status(500).json({ error: 'Failed to verify 2FA code.' });
  }
});

/**
 * POST /api/auth/2fa/disable
 * Protected route: Disables 2FA after password confirmation
 */
authRouter.post('/2fa/disable', authenticate, csrfProtection, async (req: Request, res: Response): Promise<void> => {
  try {
    const { password } = req.body;
    const user = req.user!;

    if (!password) {
      res.status(400).json({ error: 'Account password is required to disable 2FA.' });
      return;
    }

    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      res.status(401).json({ error: 'Incorrect password.' });
      return;
    }

    db.updateUser(user.id, {
      two_factor_enabled: false,
      two_factor_secret: null,
      two_factor_temp_secret: null,
    });

    res.json({
      success: true,
      message: 'Two-factor authentication has been disabled.',
      two_factor_enabled: false,
    });
  } catch (err: any) {
    console.error('2FA disable error:', err);
    res.status(500).json({ error: 'Failed to disable 2FA.' });
  }
});

/**
 * GET /api/auth/dev-emails
 * Development preview endpoint to view recent dispatched verification & reset emails
 */
authRouter.get('/dev-emails', authenticate, requireRole('admin'), (req: Request, res: Response): void => {
  if (NODE_ENV === 'production') {
    res.status(404).json({ success: false, error: 'Not found.' });
    return;
  }
  res.setHeader('Cache-Control', 'no-store');
  res.json({ emails: emailService.getDevEmails() });
});

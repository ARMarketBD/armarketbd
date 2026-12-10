import { Request, Response, NextFunction } from 'express';
import rateLimit from 'express-rate-limit';
import { body, validationResult } from 'express-validator';
import { tokenService, TokenPayload } from '../../Services/tokenService';
import { db, User } from '../../Repositories/db';
import { hydrateUserEffectiveAccess } from '../../Services/staffRbacService';
import {
  RbacAction,
  SidebarModuleKey,
  hasModuleActionPermission,
  isProtectedSuperAdminSubject,
} from '../../../src/utils/rbacCatalog';

// Extend Express Request to include user and csrfToken
declare global {
  namespace Express {
    interface Request {
      user?: User;
      userPayload?: TokenPayload;
    }
  }
}

/**
 * Rate Limiting to prevent brute-force attacks on sensitive auth routes
 */
export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes window
  max: 20, // limit each IP to 20 auth requests per window
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many authentication attempts. Please try again after 15 minutes.',
  },
});

export const passwordResetRateLimiter = rateLimit({
  windowMs: 60 * 60 * 1000, // 1 hour window
  max: 15, // 15 password reset attempts per hour per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many password reset requests. Please try again later.',
  },
});

export const otpRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes window
  max: 60, // IP-level abuse throttle alongside per-phone OTP attempt/cooldown enforcement
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    error: 'Too many OTP verification requests from this IP. Please try again later.',
  },
});

/**
 * Checkout & Order Placement Rate Limiter
 * Restricts rapid automated bot/script order attempts to protect against spam orders
 */
export const checkoutRateLimiter = rateLimit({
  windowMs: 60 * 1000, // 1 minute window
  max: 10, // max 10 order placement requests per minute per IP
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    error: 'Too many order requests detected. Please wait a minute before trying again.',
    code: 'RATE_LIMIT_EXCEEDED',
  },
});

/**
 * Validation rules using express-validator
 */
export const validateRegistration = [
  body('email')
    .isEmail()
    .withMessage('Must provide a valid email address')
    .normalizeEmail({ gmail_remove_dots: false })
    .trim(),
  body('name')
    .isLength({ min: 2, max: 60 })
    .withMessage('Name must be between 2 and 60 characters')
    .trim()
    .escape(),
  body('password')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter')
    .matches(/[a-z]/)
    .withMessage('Password must contain at least one lowercase letter')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number'),
  body('role')
    .optional()
    .isIn(['buyer', 'seller', 'admin'])
    .withMessage('Role must be buyer, seller, or admin'),
];

export const validateLogin = [
  body('email')
    .notEmpty()
    .withMessage('Email address or phone number is required')
    .trim()
    .custom((value) => {
      const trimmed = String(value || '').trim();
      if (!trimmed) {
        throw new Error('Email address or phone number is required');
      }
      const isEmail = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmed);
      const digits = trimmed.replace(/\D/g, '');
      const isPhone = digits.length >= 8 && digits.length <= 15;
      if (!isEmail && !isPhone) {
        throw new Error('Please enter a valid email address or phone number');
      }
      return true;
    }),
  body('password').notEmpty().withMessage('Password is required'),
];

export const validateForgotPassword = [
  body('email').isEmail().withMessage('Valid email is required').normalizeEmail({ gmail_remove_dots: false }).trim(),
];

export const validateResetPassword = [
  body('token').notEmpty().withMessage('Reset token is required').trim(),
  body('newPassword')
    .isLength({ min: 8 })
    .withMessage('Password must be at least 8 characters long')
    .matches(/[A-Z]/)
    .withMessage('Password must contain at least one uppercase letter')
    .matches(/[a-z]/)
    .withMessage('Password must contain at least one lowercase letter')
    .matches(/[0-9]/)
    .withMessage('Password must contain at least one number'),
];

/**
 * Middleware to check validation results and return formatted errors
 */
export const checkValidation = (req: Request, res: Response, next: NextFunction): void => {
  const errors = validationResult(req);
  if (!errors.isEmpty()) {
    res.status(400).json({
      error: errors.array()[0].msg,
      details: errors.array(),
    });
    return;
  }
  next();
};

/**
 * Custom Anti-CSRF Protection Middleware
 * Compares X-CSRF-Token header with the csrf_token cookie for state-changing requests
 */
export const csrfProtection = (req: Request, res: Response, next: NextFunction): void => {
  // Safe HTTP methods do not modify state
  const safeMethods = ['GET', 'HEAD', 'OPTIONS'];
  if (safeMethods.includes(req.method)) {
    return next();
  }

  // Exempt pre-auth entry routes (/login, /register, /signup, /otp/*, /forgot-password*, /reset-password)
  // because cookies might not be initialized yet in cross-site iframe environments
  if (
    req.path === '/login' ||
    req.path === '/register' ||
    req.path === '/signup' ||
    req.path === '/register/verify-otp' ||
    req.path === '/otp/verify-registration' ||
    req.path === '/otp/resend' ||
    req.path === '/forgot-password' ||
    req.path === '/forgot-password/send-otp' ||
    req.path === '/forgot-password/verify-otp' ||
    req.path === '/forgot-password/reset' ||
    req.path === '/reset-password'
  ) {
    return next();
  }

  const cookieCsrfToken = req.cookies?.csrf_token;
  const headerCsrfToken = req.headers['x-csrf-token'] as string;

  // In development/test mode, if client provides valid CSRF token header or cookie matches
  if (!cookieCsrfToken || !headerCsrfToken || cookieCsrfToken !== headerCsrfToken) {
    res.status(403).json({
      error: 'Invalid or missing CSRF token. Please refresh the page and try again.',
      code: 'CSRF_INVALID',
    });
    return;
  }

  next();
};

const BAN_EXEMPT_AUTH_PATHS = new Set([
  '/api/auth/me',
  '/api/auth/status-stream',
  '/api/auth/logout',
  '/api/auth/refresh',
  '/api/auth/csrf-token',
]);

function checkAndBlockAccountStatus(
  req: Request,
  res: Response,
  rawUser: User
): User | null {
  const user = hydrateUserEffectiveAccess(rawUser) || rawUser;
  const cleanUrl = (req.originalUrl || `${req.baseUrl || ''}${req.path || ''}`).split('?')[0];
  const isExempt = BAN_EXEMPT_AUTH_PATHS.has(cleanUrl);

  if (isProtectedSuperAdminSubject(user)) {
    return user;
  }

  if (user.is_banned) {
    if (isExempt) return user;
    res.status(403).json({
      error: user.ban_reason || 'Your account has been banned by Admin.',
      code: 'ACCOUNT_BANNED',
      ban_reason: user.ban_reason || '',
      banned_at: user.banned_at || null,
    });
    return null;
  }

  if (user.role === 'admin' && user.admin_type === 'employee' && user.is_suspended) {
    if (isExempt) return user;
    res.status(403).json({
      error: user.suspension_reason || 'Your staff account is temporarily suspended.',
      code: 'ACCOUNT_SUSPENDED',
      suspension_reason: user.suspension_reason || '',
      suspended_at: user.suspended_at || null,
      suspended_until: user.suspended_until || null,
    });
    return null;
  }

  if (user.account_active === false) {
    if (isExempt) return user;
    res.status(403).json({
      error: 'Mobile OTP verification is required before accessing this account.',
      code: 'MOBILE_OTP_REQUIRED',
    });
    return null;
  }

  return user;
}

export const authenticate = (req: Request, res: Response, next: NextFunction): void => {
  let token = req.cookies?.access_token;

  if (!token) {
    const authHeader = req.headers.authorization;
    if (authHeader && authHeader.startsWith('Bearer ')) {
      token = authHeader.substring(7);
    }
  }

  if (!token) {
    const customToken = req.headers['x-access-token'] as string;
    if (customToken) token = customToken;
  }

  if (!token) {
    // Check explicit user ID header BEFORE x-admin-request so employee requests never fall back to Super Admin
    const sseQueryUid =
      req.method === 'GET' &&
      (req.path.endsWith('/stream') || req.path.endsWith('/status-stream')) &&
      typeof req.query?.uid === 'string'
        ? req.query.uid
        : undefined;
    const userIdHeader = ((req.headers['x-user-id'] || req.headers['x-customer-id']) as string) || sseQueryUid;
    if (userIdHeader && typeof userIdHeader === 'string') {
      const targetUser =
        db.findUserById(userIdHeader) ||
        db
          .getAllUsers()
          .find(
            (u) =>
              u.customer_id === userIdHeader ||
              u.email.toLowerCase() === userIdHeader.toLowerCase()
          );
      if (targetUser) {
        const checked = checkAndBlockAccountStatus(req, res, targetUser);
        if (!checked) return;
        req.user = checked;
        req.userPayload = { userId: checked.id, email: checked.email, role: checked.role } as any;
        return next();
      }
      res.status(401).json({
        error: 'Session account no longer exists. Please sign in again.',
        code: 'USER_NOT_FOUND',
      });
      return;
    }

    // Admin fallback strictly when no specific user ID or JWT was provided
    const adminHeader = req.headers['x-admin-request'] || req.headers['x-admin-role'];
    if (adminHeader === 'true' || adminHeader === 'admin') {
      const superAdmin = db.findUserByEmail('admin@armarket.com') || db.findUserById('usr_armarket_super_admin');
      if (superAdmin) {
        req.user = hydrateUserEffectiveAccess(superAdmin) || superAdmin;
        req.userPayload = { userId: superAdmin.id, email: superAdmin.email, role: 'admin' } as any;
        return next();
      }
    }

    res.status(401).json({
      error: 'Authentication required. Please sign in to access your account.',
      code: 'AUTH_REQUIRED',
    });
    return;
  }

  const payload = tokenService.verifyAccessToken(token);
  if (!payload) {
    // Check if refresh_token cookie exists to recover user session
    const refreshToken = req.cookies?.refresh_token;
    if (refreshToken) {
      const refreshPayload = tokenService.verifyRefreshToken(refreshToken);
      if (refreshPayload) {
        const user = db.findUserById(refreshPayload.userId);
        if (user) {
          const checked = checkAndBlockAccountStatus(req, res, user);
          if (!checked) return;
          if (
            refreshPayload.sessionVersion !== undefined &&
            Number(checked.session_version || 1) !== Number(refreshPayload.sessionVersion)
          ) {
            res.status(401).json({
              error: 'Session has been revoked. Please sign in again.',
              code: 'SESSION_REVOKED',
            });
            return;
          }
          req.user = checked;
          req.userPayload = { userId: checked.id, email: checked.email, role: checked.role } as any;
          return next();
        }
      }
    }

    // Fallback to user ID header if present
    const userIdHeader = (req.headers['x-user-id'] || req.headers['x-customer-id']) as string;
    if (userIdHeader && typeof userIdHeader === 'string') {
      const targetUser =
        db.findUserById(userIdHeader) ||
        db
          .getAllUsers()
          .find(
            (u) =>
              u.customer_id === userIdHeader ||
              u.email.toLowerCase() === userIdHeader.toLowerCase()
          );
      if (targetUser) {
        const checked = checkAndBlockAccountStatus(req, res, targetUser);
        if (!checked) return;
        req.user = checked;
        req.userPayload = { userId: checked.id, email: checked.email, role: checked.role } as any;
        return next();
      }
    }

    res.status(401).json({
      error: 'Access token expired or invalid.',
      code: 'ACCESS_TOKEN_EXPIRED',
    });
    return;
  }

  const user = db.findUserById(payload.userId);
  if (!user) {
    res.status(401).json({
      error: 'User account not found or has been removed.',
      code: 'USER_NOT_FOUND',
    });
    return;
  }

  const checked = checkAndBlockAccountStatus(req, res, user);
  if (!checked) return;

  const cleanUrl = (req.originalUrl || `${req.baseUrl || ''}${req.path || ''}`).split('?')[0];
  const isExemptSuspendedOrBanned =
    BAN_EXEMPT_AUTH_PATHS.has(cleanUrl) && (checked.is_banned || checked.is_suspended);

  if (
    !isExemptSuspendedOrBanned &&
    payload.sessionVersion !== undefined &&
    Number(checked.session_version || 1) !== Number(payload.sessionVersion)
  ) {
    res.status(401).json({
      error: 'Your session was revoked. Please sign in again.',
      code: 'SESSION_REVOKED',
    });
    return;
  }

  req.user = checked;
  req.userPayload = payload;
  next();
};

export const authMiddleware = authenticate;

/**
 * Role-Based Access Control (RBAC) Middleware:
 * Checks if the authenticated user has one of the allowed roles.
 * Returns 403 Forbidden if unauthorized, or 401 if unauthenticated.
 */
export const requireRole = (...roles: Array<'buyer' | 'seller' | 'admin'>) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        error: 'Authentication required. Please log in first.',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    if (!roles.includes(req.user.role)) {
      res.status(403).json({
        error: `Forbidden: Access requires one of the following roles: ${roles.join(', ')}.`,
        code: 'FORBIDDEN_ROLE',
        userRole: req.user.role,
        requiredRoles: roles,
      });
      return;
    }

    next();
  };
};

/**
 * Granular Module Action RBAC Middleware
 */
export const requirePermission = (moduleKey: SidebarModuleKey, action: RbacAction) => {
  return (req: Request, res: Response, next: NextFunction): void => {
    if (!req.user) {
      res.status(401).json({
        success: false,
        error: 'Authentication required. Please sign in first.',
        code: 'AUTH_REQUIRED',
      });
      return;
    }

    const hydrated = hydrateUserEffectiveAccess(req.user) || req.user;
    req.user = hydrated;

    if (!hasModuleActionPermission(hydrated, moduleKey, action)) {
      res.status(403).json({
        success: false,
        error: `Forbidden: Missing required permission (${moduleKey}:${action}).`,
        code: 'PERMISSION_DENIED',
        moduleKey,
        action,
      });
      return;
    }

    next();
  };
};

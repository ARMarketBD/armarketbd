import React, { createContext, useContext, useState, useEffect, useCallback, useMemo, useRef } from 'react';
import { authApi, AuthUser, DevEmail, getCsrfToken } from '../services/authApi';

export interface LogoutOptions {
  redirectHome?: boolean;
}

export interface AuthContextType {
  user: AuthUser | null;
  isAuthenticated: boolean;
  isLoading: boolean;
  loginSessionId: string;
  role: 'buyer' | 'seller' | 'admin' | null;
  csrfToken: string | null;
  devEmails: DevEmail[];
  isMailboxOpen: boolean;
  setIsMailboxOpen: (open: boolean) => void;
  login: (credentials: { email: string; password: string }) => Promise<{
    success: boolean;
    require2FA?: boolean;
    tempToken?: string;
    error?: string;
    code?: string;
    suspended_until?: string | null;
    suspension_reason?: string;
    ban_reason?: string;
    phone?: string;
    phoneMasked?: string;
    user?: AuthUser;
  }>;
  login2FA: (tempToken: string, code: string) => Promise<{
    success: boolean;
    error?: string;
    code?: string;
    suspended_until?: string | null;
    suspension_reason?: string;
    ban_reason?: string;
    user?: AuthUser;
  }>;
  register: (data: { name: string; store_name?: string; email: string; password: string; role?: string; phone?: string; business_type?: string }) => Promise<{
    success: boolean;
    requiresOtp?: boolean;
    phone?: string;
    phoneMasked?: string;
    expiresInMinutes?: number;
    cooldownSeconds?: number;
    retryAfterSeconds?: number;
    sandbox?: boolean;
    message?: string;
    error?: string;
    user?: AuthUser;
  }>;
  verifyRegistrationOtp: (phone: string, otp: string) => Promise<{
    success: boolean;
    message?: string;
    error?: string;
    remainingAttempts?: number;
    retryAfterSeconds?: number;
    user?: AuthUser;
  }>;
  resendOtp: (phone: string, purpose: 'registration' | 'password_reset') => Promise<{
    success: boolean;
    phone?: string;
    phoneMasked?: string;
    expiresInMinutes?: number;
    cooldownSeconds?: number;
    retryAfterSeconds?: number;
    sandbox?: boolean;
    message?: string;
    error?: string;
  }>;
  verifyEmail: (token: string) => Promise<{
    success: boolean;
    message?: string;
    error?: string;
  }>;
  refreshUser: () => Promise<void>;
  logout: (options?: LogoutOptions) => Promise<void>;
  setUser: React.Dispatch<React.SetStateAction<AuthUser | null>>;
  updateUserSession: (updatedFields: Partial<AuthUser>) => void;
  fetchDevEmails: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

const LOGIN_SESSION_STORAGE_KEY = 'armarket_login_session_id';

function createFreshSessionId(): string {
  return `sess_${Date.now()}_${Math.random().toString(36).slice(2, 9)}`;
}

function clearCouponPopupDismissalsInSession(): void {
  try {
    if (typeof window === 'undefined') return;
    for (let i = sessionStorage.length - 1; i >= 0; i--) {
      const k = sessionStorage.key(i);
      if (k && k.startsWith('armarket_dismissed_coupon_popups_')) {
        sessionStorage.removeItem(k);
      }
    }
  } catch {}
}

export const AuthProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [user, setUser] = useState<AuthUser | null>(() => {
    if (typeof window !== 'undefined') {
      try {
        const stored = sessionStorage.getItem('armarket_auth_user') || localStorage.getItem('armarket_auth_user');
        if (stored) return JSON.parse(stored);
      } catch {}
    }
    return null;
  });
  const [loginSessionId, setLoginSessionId] = useState<string>(() => {
    if (typeof window !== 'undefined') {
      try {
        const existing = sessionStorage.getItem(LOGIN_SESSION_STORAGE_KEY);
        if (existing) return existing;
        const fresh = createFreshSessionId();
        sessionStorage.setItem(LOGIN_SESSION_STORAGE_KEY, fresh);
        return fresh;
      } catch {}
    }
    return createFreshSessionId();
  });
  const [isLoading, setIsLoading] = useState<boolean>(true);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [devEmails, setDevEmails] = useState<DevEmail[]>([]);
  const [isMailboxOpen, setIsMailboxOpen] = useState<boolean>(false);
  const isLoggingOutRef = useRef<boolean>(false);
  const authEpochRef = useRef<number>(0);

  const isAuthenticated = useMemo(() => !!user, [user]);
  const role = useMemo<'buyer' | 'seller' | 'admin' | null>(() => (user ? user.role : null), [user]);

  const rotateLoginSession = useCallback(() => {
    clearCouponPopupDismissalsInSession();
    const nextId = createFreshSessionId();
    try {
      sessionStorage.setItem(LOGIN_SESSION_STORAGE_KEY, nextId);
    } catch {}
    setLoginSessionId(nextId);
  }, []);

  const fetchDevEmails = useCallback(async () => {
    try {
      const list = await authApi.getDevEmails();
      setDevEmails(list);
    } catch {
      // Ignore background mailbox poll errors
    }
  }, []);

  /**
   * Automatic session check (GET /api/auth/me) with transparent refresh fallback
   */
  const refreshUser = useCallback(async () => {
    const startEpoch = authEpochRef.current;
    try {
      const currentUser = await authApi.getMe();
      if (!isLoggingOutRef.current && authEpochRef.current === startEpoch) {
        setUser(currentUser);
      }
    } catch {
      if (!isLoggingOutRef.current && authEpochRef.current === startEpoch) {
        setUser(null);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  const login = useCallback(
    async (credentials: { email: string; password: string }) => {
      const res = await authApi.login(credentials);
      if (res.success && res.user) {
        rotateLoginSession();
        setUser(res.user);
      }
      return res;
    },
    [rotateLoginSession]
  );

  const login2FA = useCallback(
    async (tempToken: string, code: string) => {
      const res = await authApi.login2FA(tempToken, code);
      if (res.success && res.user) {
        rotateLoginSession();
        setUser(res.user);
      }
      return res;
    },
    [rotateLoginSession]
  );

  const register = useCallback(
    async (data: { name: string; store_name?: string; email: string; password: string; role?: string; phone?: string; business_type?: string }) => {
      const res = await authApi.register(data);
      if (res.success && res.user && !res.requiresOtp) {
        rotateLoginSession();
        setUser(res.user);
        await fetchDevEmails();
      }
      return res;
    },
    [fetchDevEmails, rotateLoginSession]
  );

  const verifyRegistrationOtp = useCallback(
    async (phone: string, otp: string) => {
      const res = await authApi.verifyRegistrationOtp(phone, otp);
      if (res.success && res.user) {
        rotateLoginSession();
        setUser(res.user);
        await fetchDevEmails();
      }
      return res;
    },
    [fetchDevEmails, rotateLoginSession]
  );

  const resendOtp = useCallback(async (phone: string, purpose: 'registration' | 'password_reset') => {
    return authApi.resendOtp(phone, purpose);
  }, []);

  const verifyEmail = useCallback(
    async (token: string) => {
      const res = await authApi.verifyEmail(token);
      if (res.success) {
        await refreshUser();
      }
      return res;
    },
    [refreshUser]
  );

  const logout = useCallback(async (options?: LogoutOptions) => {
    const shouldRedirectHome = options?.redirectHome !== false;
    isLoggingOutRef.current = true;
    authEpochRef.current += 1;

    if (shouldRedirectHome && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('armarket_signed_out'));
    }

    setUser(null);
    rotateLoginSession();

    try {
      await authApi.logout();
      try {
        sessionStorage.removeItem('armarket_auth_user');
        localStorage.removeItem('armarket_auth_user');
        localStorage.removeItem('ar_return_url');
      } catch {}
    } finally {
      isLoggingOutRef.current = false;
    }
  }, [rotateLoginSession]);

  const updateUserSession = useCallback((updatedFields: Partial<AuthUser>) => {
    if (isLoggingOutRef.current) return;
    setUser((prev) => {
      if (!prev) return null;
      const merged = { ...prev, ...updatedFields };
      try {
        sessionStorage.setItem('armarket_auth_user', JSON.stringify(merged));
        localStorage.setItem('armarket_auth_user', JSON.stringify(merged));
      } catch {}
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new CustomEvent('armarket_user_updated', { detail: merged }));
      }
      return merged;
    });
  }, []);

  // Listen for real-time user updates from anywhere in the app
  useEffect(() => {
    const handleSync = (e: Event) => {
      if (isLoggingOutRef.current) return;
      const ce = e as CustomEvent<AuthUser>;
      if (ce?.detail) {
        setUser((prev) => (prev ? { ...prev, ...ce.detail } : null));
      }
    };
    window.addEventListener('armarket_user_updated', handleSync);
    return () => {
      window.removeEventListener('armarket_user_updated', handleSync);
    };
  }, []);

  // Subscribe to real-time moderation status updates (ban/unban, suspend/unsuspend, feed restriction)
  useEffect(() => {
    if (!user?.id) return;

    let es: EventSource | null = null;
    if (typeof window !== 'undefined' && typeof EventSource !== 'undefined') {
      const streamUrl = `/api/auth/status-stream?uid=${encodeURIComponent(user.id)}`;
      es = new EventSource(streamUrl, { withCredentials: true });
      es.addEventListener('user:status', (event: MessageEvent) => {
        try {
          const payload = JSON.parse(event.data);
          if (payload && (!payload.id || payload.id === user.id)) {
            updateUserSession({
              is_locked: Boolean(payload.is_locked),
              lock_reason: payload.lock_reason || '',
              is_suspended: Boolean(payload.is_suspended),
              suspended_at: payload.suspended_at ?? null,
              suspended_until: payload.suspended_until ?? null,
              suspension_reason: payload.suspension_reason || '',
              is_banned: Boolean(payload.is_banned),
              ban_reason: payload.ban_reason || '',
              banned_at: payload.banned_at ?? null,
              feed_restricted: Boolean(payload.feed_restricted),
              feed_restriction_reason: payload.feed_restriction_reason || '',
            });
          }
        } catch {}
      });
    }

    const handleFocusRefresh = () => {
      refreshUser();
    };
    const handleVisibilityRefresh = () => {
      if (document.visibilityState === 'visible') {
        refreshUser();
      }
    };

    window.addEventListener('focus', handleFocusRefresh);
    document.addEventListener('visibilitychange', handleVisibilityRefresh);

    return () => {
      if (es) es.close();
      window.removeEventListener('focus', handleFocusRefresh);
      document.removeEventListener('visibilitychange', handleVisibilityRefresh);
    };
  }, [user?.id, refreshUser, updateUserSession]);

  // On initial mount: retrieve anti-CSRF token and verify HTTP-Only cookie via GET /api/auth/me
  useEffect(() => {
    let isMounted = true;
    async function initAuth() {
      try {
        const token = await getCsrfToken();
        if (isMounted) setCsrfToken(token);
        await refreshUser();
        await fetchDevEmails();
      } catch (err) {
        console.error('Initial authentication check error:', err);
        if (isMounted) setIsLoading(false);
      }
    }
    initAuth();
    return () => {
      isMounted = false;
    };
  }, [refreshUser, fetchDevEmails]);

  return (
    <AuthContext.Provider
      value={{
        user,
        isAuthenticated,
        isLoading,
        loginSessionId,
        role,
        csrfToken,
        devEmails,
        isMailboxOpen,
        setIsMailboxOpen,
        login,
        login2FA,
        register,
        verifyRegistrationOtp,
        resendOtp,
        verifyEmail,
        refreshUser,
        logout,
        setUser,
        updateUserSession,
        fetchDevEmails,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth must be used within an AuthProvider');
  }
  return context;
};

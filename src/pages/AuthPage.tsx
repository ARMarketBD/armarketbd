import React, { useState, useEffect } from 'react';
import {
  User,
  Lock,
  Mail,
  Store,
  ShieldCheck,
  ArrowRight,
  KeyRound,
  CheckCircle2,
  AlertCircle,
  Eye,
  EyeOff,
  ShoppingBag,
  Building2,
  RefreshCw,
  ExternalLink,
  ShieldAlert,
  Phone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/authApi';
import { OtpInputBoxes } from '../components/OtpInputBoxes';
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Card } from '../components/ui/card';
import { Badge } from '../components/ui/badge';
import { Label } from '../components/ui/label';

interface AuthPageProps {
  initialMode?: 'login' | 'register' | 'verify' | 'forgot' | 'reset';
  onNavigateHome: () => void;
  onNavigateAdmin?: () => void;
  onNavigatePage?: (pageId: string, urlPath?: string) => void;
  onShowToast: (msg: string) => void;
}

export const AuthPage: React.FC<AuthPageProps> = ({
  initialMode = 'login',
  onNavigateHome,
  onNavigateAdmin,
  onNavigatePage,
  onShowToast,
}) => {
  const { user, isAuthenticated, login, login2FA, register, verifyRegistrationOtp, resendOtp, verifyEmail, fetchDevEmails } = useAuth();

  const [mode, setMode] = useState<'login' | 'register' | 'register_otp' | '2fa' | 'forgot' | 'forgot_otp' | 'reset' | 'verify'>(
    initialMode === 'verify' ? 'verify' : initialMode === 'register' ? 'register' : initialMode === 'forgot' ? 'forgot' : 'login'
  );

  const [role, setRole] = useState<'buyer' | 'seller'>('buyer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [tokenInput, setTokenInput] = useState('');

  // OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpPhoneMasked, setOtpPhoneMasked] = useState('');
  const [otpExpiresIn, setOtpExpiresIn] = useState(15);
  const [otpCooldown, setOtpCooldown] = useState(60);
  const [otpResending, setOtpResending] = useState(false);
  const [otpResetToken, setOtpResetToken] = useState('');

  // 2FA state
  const [temp2FAToken, setTemp2FAToken] = useState('');
  const [totpCode, setTotpCode] = useState('');

  // Status feedback
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const handleRoleRedirect = React.useCallback((targetUser: { role: string; business_type?: string }) => {
    if (targetUser.role === 'admin') {
      if (onNavigateAdmin) onNavigateAdmin();
      else if (onNavigatePage) onNavigatePage('admin', '/admin');
      else onNavigateHome();
    } else if (targetUser.role === 'seller') {
      const catKey = (targetUser.business_type || 'Retailer').toLowerCase();
      if (onNavigatePage) {
        onNavigatePage(`seller-${catKey}-dashboard`, `/seller/${catKey}/dashboard`);
      } else {
        window.location.href = `/seller/${catKey}/dashboard`;
      }
    } else {
      if (onNavigatePage) {
        onNavigatePage('customer-dashboard', '/customer-dashboard');
      } else {
        onNavigateHome();
      }
    }
  }, [onNavigateAdmin, onNavigatePage, onNavigateHome]);

  // Keep the visible auth view in sync when navigation switches between /login and /register.
  useEffect(() => {
    setMode(initialMode === 'verify' ? 'verify' : initialMode === 'register' ? 'register' : initialMode === 'forgot' ? 'forgot' : 'login');
    setErrorMessage(null);
    setSuccessMessage(null);
  }, [initialMode]);

  // Redirect authenticated users away from auth forms
  useEffect(() => {
    if (isAuthenticated && user) {
      handleRoleRedirect(user);
    }
  }, [isAuthenticated, user, handleRoleRedirect]);

  // Parse URL tokens on load
  useEffect(() => {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const vToken = urlParams.get('verify_token');
      const rToken = urlParams.get('reset_token');
      if (vToken) {
        setTokenInput(vToken);
        setMode('verify');
        handleVerifyToken(vToken);
      } else if (rToken) {
        setTokenInput(rToken);
        setMode('reset');
      }
    } catch {
      // Ignored
    }
  }, []);

  const handleVerifyToken = async (tok: string) => {
    if (!tok.trim()) return;
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await verifyEmail(tok.trim());
      if (res.success) {
        setSuccessMessage(res.message || 'Email verified successfully! You have full marketplace trading privileges.');
        onShowToast('Email verified successfully!');
      } else {
        setErrorMessage(res.error || 'Verification token is invalid or has expired.');
      }
    } catch {
      setErrorMessage('Network error during email verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      const res = await login({ email, password });
      if (res.require2FA && res.tempToken) {
        setTemp2FAToken(res.tempToken);
        setMode('2fa');
        setSuccessMessage('Two-Factor Authentication is enabled. Please enter your 6-digit TOTP code.');
      } else if (res.success && res.user) {
        onShowToast(`Welcome back, ${res.user.name}!`);
        handleRoleRedirect(res.user);
      } else {
        if (res.code === 'ACCOUNT_SUSPENDED') {
          const untilText = res.suspended_until
            ? ` (Until ${new Date(res.suspended_until).toLocaleString()})`
            : '';
          setErrorMessage(
            `Account temporarily suspended${untilText}: ${res.suspension_reason || res.error || 'Contact Super Admin.'}`
          );
        } else if (res.code === 'ACCOUNT_BANNED') {
          setErrorMessage(
            `Account permanently banned: ${res.ban_reason || res.error || 'Contact Super Admin.'}`
          );
        } else {
          setErrorMessage(res.error || 'Invalid email or password.');
        }
      }
    } catch {
      setErrorMessage('Network error during sign in.');
    } finally {
      setLoading(false);
    }
  };

  const handle2FASubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpCode.trim() || !temp2FAToken) return;

    setErrorMessage(null);
    setLoading(true);

    try {
      const res = await login2FA(temp2FAToken, totpCode.trim());
      if (res.success && res.user) {
        onShowToast(`Two-Factor Authentication verified. Welcome, ${res.user.name}!`);
        handleRoleRedirect(res.user);
      } else {
        setErrorMessage(res.error || 'Invalid 2FA code. Please check your Authenticator app.');
      }
    } catch {
      setErrorMessage('Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    // 1. Password Match Validation
    if (password !== confirmPassword) {
      setErrorMessage('Set Password and Confirm Password do not match.');
      return;
    }

    // 2. Email Validation
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(email)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }

    // 3. Mobile Number Validation (10 digits)
    if (!phoneDigits.trim() || phoneDigits.length !== 10) {
      setErrorMessage('Please enter your 10-digit mobile number (e.g. 1712345678).');
      return;
    }

    setLoading(true);

    try {
      const fullPhoneNumber = `880${phoneDigits.trim()}`;
      const res = await register({ name, email, password, role: 'buyer', phone: fullPhoneNumber });
      if (res.success && res.requiresOtp && res.phone) {
        setOtpPhone(res.phone);
        setOtpPhoneMasked(res.phoneMasked || res.phone);
        setOtpExpiresIn(res.expiresInMinutes || 15);
        setOtpCooldown(res.cooldownSeconds || 60);
        setSuccessMessage(res.message || `Verification OTP sent to ${res.phoneMasked || res.phone}.`);
        setMode('register_otp');
        onShowToast('Verification OTP sent to your mobile number!');
      } else if (res.success && res.user) {
        onShowToast('Account registered and logged in successfully!');
        handleRoleRedirect(res.user);
      } else {
        setErrorMessage(res.error || 'Failed to create account.');
      }
    } catch {
      setErrorMessage('Network error during registration.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyRegistrationOtp = async (otpCode: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      const res = await verifyRegistrationOtp(otpPhone, otpCode);
      if (res.success && res.user) {
        onShowToast('Mobile verified! Welcome to AR Market BD.');
        handleRoleRedirect(res.user);
      } else {
        setErrorMessage(res.error || 'Invalid or expired OTP.');
      }
    } catch {
      setErrorMessage('Network error during OTP verification.');
    } finally {
      setLoading(false);
    }
  };

  const handleResendOtp = async (purpose: 'registration' | 'password_reset'): Promise<boolean> => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setOtpResending(true);
    try {
      const res = await resendOtp(otpPhone, purpose);
      if (res.success) {
        setOtpExpiresIn(res.expiresInMinutes || 15);
        setOtpCooldown(res.cooldownSeconds || 60);
        setSuccessMessage(res.message || 'A new verification code has been sent.');
        onShowToast('OTP resent successfully.');
        return true;
      }
      setErrorMessage(res.error || 'Unable to resend OTP.');
      return false;
    } catch {
      setErrorMessage('Network error while resending OTP.');
      return false;
    } finally {
      setOtpResending(false);
    }
  };

  const handleForgotPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (!phoneDigits.trim() || phoneDigits.length !== 10) {
      setErrorMessage('Please enter your registered 10-digit mobile number (e.g. 1712345678).');
      return;
    }

    setLoading(true);
    try {
      const fullPhone = `880${phoneDigits.trim()}`;
      const res = await authApi.sendForgotPasswordOtp(fullPhone);
      if (res.success && res.phone) {
        setOtpPhone(res.phone);
        setOtpPhoneMasked(res.phoneMasked || res.phone);
        setOtpExpiresIn(res.expiresInMinutes || 15);
        setOtpCooldown(res.cooldownSeconds || 60);
        setSuccessMessage(res.message || 'Password reset OTP sent to your mobile number.');
        setMode('forgot_otp');
      } else {
        setErrorMessage(res.error || 'Unable to send password reset OTP.');
      }
    } catch {
      setErrorMessage('Network error while sending reset OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerifyForgotPasswordOtp = async (otpCode: string) => {
    setErrorMessage(null);
    setSuccessMessage(null);
    setLoading(true);
    try {
      const res = await authApi.verifyForgotPasswordOtp(otpPhone, otpCode);
      if (res.success && res.resetToken) {
        setOtpResetToken(res.resetToken);
        setNewPassword('');
        setConfirmNewPassword('');
        setSuccessMessage(res.message || 'OTP verified. Choose a strong new password below.');
        setMode('reset');
      } else {
        setErrorMessage(res.error || 'Invalid or expired OTP.');
      }
    } catch {
      setErrorMessage('Network error verifying reset OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleResetPasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    if (newPassword !== confirmNewPassword) {
      setErrorMessage('New Password and Confirm Password do not match.');
      return;
    }

    setLoading(true);
    try {
      const res = otpResetToken
        ? await authApi.resetPasswordWithOtp(otpPhone, otpResetToken, newPassword)
        : await authApi.resetPassword(tokenInput, newPassword);
      if (res.success) {
        setOtpResetToken('');
        setTokenInput('');
        setNewPassword('');
        setConfirmNewPassword('');
        setSuccessMessage(res.message || 'Password reset successfully! You can now sign in.');
        onShowToast('Password reset successfully!');
        setTimeout(() => setMode('login'), 1500);
      } else {
        setErrorMessage(res.error || 'Failed to reset password. Session may have expired.');
      }
    } catch {
      setErrorMessage('Error resetting password.');
    } finally {
      setLoading(false);
    }
  };

  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password);
  const isPasswordValid = hasMinLength && hasUppercase && hasLowercase && hasNumber && hasSpecialChar;

  const handleMobileNumberChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;
    let digits = raw.replace(/\D/g, '');
    if (digits.startsWith('880') && digits.length > 3) {
      digits = digits.slice(3);
    }
    if (digits.length > 10) {
      digits = digits.slice(0, 10);
    }
    setPhoneDigits(digits);
  };

  const isRegistrationPage = mode === 'register' || mode === 'register_otp';

  return (
    <div className={isRegistrationPage ? 'min-h-[calc(100vh-5rem)] flex items-center justify-center bg-teal-subtle px-3 py-6 sm:px-6 sm:py-10' : 'py-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto'}>
      <div className={isRegistrationPage ? 'grid w-full max-w-6xl grid-cols-1 items-stretch gap-0 overflow-hidden rounded-3xl bg-white shadow-[0_18px_55px_rgba(0,80,80,0.12)] lg:grid-cols-12' : 'grid grid-cols-1 lg:grid-cols-12 gap-8 items-start'}>
        {/* Desktop registration form is paired with the promotional panel on the right. */}
        {/* Left Col: Security Architecture & Trust Banner */}
        {!isRegistrationPage && (
        <div className="lg:col-span-5 bg-gradient-to-br from-brand-accent to-brand rounded-3xl p-8 text-brand-foreground shadow-xl flex flex-col justify-between min-h-[460px]">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-brand-foreground/10 backdrop-blur-xs rounded-full text-xs font-semibold text-brand-foreground/90 mb-6 border border-brand-foreground/20">
              <ShieldCheck className="w-4 h-4 text-brand-foreground/80" />
              <span>Production Security Architecture</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display leading-tight mb-4">
              Secure Multi-Vendor Authentication System
            </h1>
            <p className="text-brand-foreground/90 text-xs sm:text-sm leading-relaxed mb-6">
              AR Market BD protects buyers, wholesalers, and international importers with pure HTTP-Only cookie security, eliminating XSS vulnerabilities and securing high-value transactions.
            </p>

            <div className="space-y-3.5 text-xs text-brand-foreground/90">
              <div className="flex items-start gap-3 p-3 bg-brand-foreground/10 rounded-2xl border border-brand-foreground/10">
                <ShieldCheck className="w-5 h-5 text-brand-foreground/80 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-brand-foreground">Dual-Token Cookie Protection</h4>
                  <p className="text-2xs text-brand-foreground/90">
                    15-minute Access Token & 7-day SHA-256 hashed Refresh Token stored strictly in HTTP-Only, SameSite=Strict cookies.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-brand-foreground/10 rounded-2xl border border-brand-foreground/10">
                <KeyRound className="w-5 h-5 text-brand-foreground/80 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-brand-foreground">Two-Factor Authentication (TOTP)</h4>
                  <p className="text-2xs text-brand-foreground/90">
                    Industry standard speakeasy TOTP verification compatible with Google Authenticator and Authy.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-brand-foreground/10 rounded-2xl border border-brand-foreground/10">
                <Lock className="w-5 h-5 text-brand-foreground/80 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-brand-foreground">Anti-CSRF & Bcrypt Hashing</h4>
                  <p className="text-2xs text-brand-foreground/90">
                    Bcrypt password hashing with cost factor 12 and double-submit Anti-CSRF header verification.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-brand-foreground/15 flex items-center justify-between text-xs text-brand-foreground/80">
            <span>AR Market BD Engine</span>
            <span className="text-2xs text-brand-foreground/80">Secure SSL Protected</span>
          </div>
        </div>

        )}

        {/* Authentication Form Card */}
        <Card className={isRegistrationPage ? 'w-full rounded-none border-0 bg-white p-5 shadow-none gap-0 sm:p-8 lg:col-span-7 lg:p-10' : 'block lg:col-span-7 p-4 sm:p-8 md:p-10 shadow-xl gap-0 overflow-visible'}>
          {isRegistrationPage ? (
            <div className="mb-6 flex flex-col items-center text-center sm:mb-7">
              <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-xl bg-primary text-white shadow-sm">
                <Store className="h-6 w-6" />
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">Create Your Account</h1>
              <p className="mt-2 max-w-md text-sm text-muted-foreground">Join AR Market BD and enjoy a smarter way to shop from trusted sellers.</p>
              <div className="mt-3 flex items-center gap-1.5 text-sm text-muted-foreground">
                <span>Already have an account?</span>
                <Button type="button" variant="link" className="h-auto p-0 font-semibold text-primary" onClick={() => { if (onNavigatePage) onNavigatePage('login', '/login'); else setMode('login'); setErrorMessage(null); setSuccessMessage(null); }}>Login here</Button>
              </div>
            </div>
          ) : (
          /* Tabs header */
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-border pb-3 sm:pb-4 mb-6 gap-3">
            <div className="flex items-center gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
              <Button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                variant={mode === 'login' || mode === '2fa' ? 'outline' : 'ghost'} size="sm"
              >
                Sign In
              </Button>
              <Button
                type="button"
                onClick={() => {
                  if (onNavigatePage) onNavigatePage('register', '/register');
                  else setMode('register');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                variant="ghost" size="sm"
              >
                Create Account
              </Button>
              <Button
                type="button"
                onClick={() => {
                  setMode('verify');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                variant={mode === 'verify' ? 'outline' : 'ghost'} size="sm"
              >
                Verify Email
              </Button>
            </div>

            <Button
              type="button"
              onClick={onNavigateHome}
              variant="ghost" size="sm"
            >
              Back to Home
            </Button>
          </div>
          )}

          {/* Feedback banners */}
          {errorMessage && (
            <div className="mb-5 p-3.5 bg-destructive/8 border border-destructive/30 text-destructive rounded-2xl text-xs flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold">Authentication Notice</p>
                <p className="text-2xs text-destructive mt-0.5">{errorMessage}</p>
              </div>
            </div>
          )}

          {successMessage && (
            <div className="mb-5 p-3.5 bg-success/8 border border-success/30 text-success rounded-2xl text-xs flex items-start gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold">Success</p>
                <p className="text-2xs text-success mt-0.5">{successMessage}</p>
              </div>
            </div>
          )}

          {/* 1. LOGIN VIEW */}
          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <Label htmlFor="auth-email-address" className="block text-xs font-semibold text-foreground mb-1">Email Address</Label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input id="auth-email-address"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@armarketbd.com"
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <Label htmlFor="auth-password" className="block text-xs font-semibold text-foreground">Password</Label>
                  <Button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setErrorMessage(null);
                      setSuccessMessage(null);
                    }}
                    variant="link" size="sm"
                  >
                    Forgot password?
                  </Button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-10 pr-10"
                  />
                  <Button aria-label="Show or hide password"
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    variant="ghost" size="icon" className="absolute right-3.5 top-1/2 -translate-y-1/2"
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading}
                size="lg" className="w-full"
              >
                <span>{loading ? 'Authenticating...' : 'Sign In to Account'}</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            </form>
          )}

          {/* 2. 2FA TOTP LOGIN VIEW */}
          {mode === '2fa' && (
            <form onSubmit={handle2FASubmit} className="space-y-4">
              <div className="p-4 bg-primary/8 rounded-2xl border border-primary/20 text-xs text-primary">
                <h4 className="font-bold flex items-center gap-1.5 mb-1">
                  <KeyRound className="w-4 h-4 text-primary" />
                  Two-Factor Authentication Code Required
                </h4>
                <p className="text-2xs text-primary">
                  Open your <strong>Google Authenticator</strong> or compatible TOTP app and enter the active 6-digit verification code.
                </p>
              </div>

              <div>
                <Label htmlFor="auth-6-digit-authenticator-code" className="block text-xs font-semibold text-foreground mb-1">
                  6-Digit Authenticator Code
                </Label>
                <Input id="auth-6-digit-authenticator-code"
                  type="text"
                  maxLength={6}
                  required
                  autoFocus
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="font-mono text-center tracking-widest"
                />
              </div>

              <Button
                type="submit"
                disabled={loading || totpCode.length !== 6}
                size="lg" className="w-full"
              >
                <span>{loading ? 'Verifying TOTP Code...' : 'Verify & Continue'}</span>
                <ArrowRight data-icon="inline-end" />
              </Button>

              <Button
                type="button"
                onClick={() => {
                  setMode('login');
                  setTotpCode('');
                }}
                variant="ghost" size="sm" className="w-full"
              >
                ← Return to standard sign in
              </Button>
            </form>
          )}

          {/* 3. REGISTER VIEW */}
          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <Label htmlFor="auth-full-name" className="block text-xs font-semibold text-foreground mb-1">Full Name</Label>
                <div className="relative">
                  <User className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input id="auth-full-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Henderson"
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="auth-email-address-2" className="block text-xs font-semibold text-foreground mb-1">Email Address</Label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input id="auth-email-address-2"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="pl-10"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <Label htmlFor="auth-mobile-number" className="block text-xs font-semibold text-foreground">Mobile Number</Label>
                  <span className="text-2xs font-semibold text-muted-foreground">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-muted-foreground" />
                    <Badge variant="soft" >
                      BD 880
                    </Badge>
                  </div>
                  <Input id="auth-mobile-number"
                    type="tel"
                    required
                    maxLength={10}
                    value={phoneDigits}
                    onChange={handleMobileNumberChange}
                    placeholder="1712345678"
                    className="pl-28 font-mono"
                  />
                </div>
                <p className="text-2xs text-muted-foreground mt-1">Prefix 880 is locked. Type remaining 10 digits (e.g. 1712345678).</p>
              </div>

              <div>
                <Label htmlFor="auth-set-password" className="block text-xs font-semibold text-foreground mb-1">Set Password</Label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input id="auth-set-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose secure password"
                    className="pl-10 pr-10"
                  />
                  <Button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    variant="ghost" size="icon" className="absolute right-3.5 top-1/2 -translate-y-1/2"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>

                {/* Password Criteria */}
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-2xs text-muted-foreground">
                  <span className={`flex items-center gap-1 ${hasMinLength ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 8+ Characters
                  </span>
                  <span className={`flex items-center gap-1 ${hasUppercase ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 1 Uppercase Letter
                  </span>
                  <span className={`flex items-center gap-1 ${hasLowercase ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 1 Lowercase Letter
                  </span>
                  <span className={`flex items-center gap-1 ${hasNumber ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 1 Number
                  </span>
                  <span className={`flex items-center gap-1 col-span-2 ${hasSpecialChar ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 1 Special Character (@, #, $, %, etc.)
                  </span>
                </div>
              </div>

              <div>
                <Label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-foreground mb-1">Confirm Password</Label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm secure password"
                    className="pl-10 pr-10"
                  />
                  <Button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    variant="ghost" size="icon" className="absolute right-3.5 top-1/2 -translate-y-1/2"
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading || !isPasswordValid}
                size="lg" className="w-full"
              >
                <span>{loading ? 'Sending Verification OTP...' : 'Verify & Register'}</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            </form>
          )}

          {/* 3B. REGISTER MOBILE OTP VERIFICATION VIEW */}
          {mode === 'register_otp' && (
            <OtpInputBoxes
              title="Verify Your Mobile Number"
              subtitle="Enter the 6-digit verification code sent via SMS to activate your AR Market BD account."
              phoneMasked={otpPhoneMasked}
              expiresInMinutes={otpExpiresIn}
              initialCooldownSeconds={otpCooldown}
              loading={loading}
              resending={otpResending}
              errorMessage={null}
              successMessage={null}
              submitLabel="Verify & Activate Account"
              onVerify={handleVerifyRegistrationOtp}
              onResend={() => handleResendOtp('registration')}
              onBack={() => {
                setMode('register');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              backLabel="Edit registration details"
            />
          )}

          {/* 4. EMAIL VERIFICATION DEDICATED VIEW */}
          {mode === 'verify' && (
            <div className="space-y-6 text-center py-4">
              <div className="w-16 h-16 rounded-2xl bg-primary/8 text-primary flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-8 h-8 text-primary" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-foreground font-display">Email Verification Status</h3>
                <p className="text-xs text-muted-foreground max-w-sm mx-auto mt-1">
                  Validate your email to activate full wholesale order capabilities and secure buyer protection.
                </p>
              </div>

              <div className="bg-muted p-4 rounded-2xl border border-border text-left space-y-3">
                <Label htmlFor="auth-enter-verification-token" className="block text-xs font-semibold text-foreground">Enter Verification Token:</Label>
                <div className="flex gap-2">
                  <Input id="auth-enter-verification-token"
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste 64-character verification token"
                    className="flex-1 font-mono"
                  />
                  <Button
                    type="button"
                    onClick={() => handleVerifyToken(tokenInput)}
                    disabled={loading || !tokenInput.trim()}
                  >
                    {loading ? 'Verifying...' : 'Verify Now'}
                  </Button>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-center text-xs">
                <Button
                  type="button"
                  onClick={() => setMode('login')}
                  variant="ghost" size="sm"
                >
                  Go to Sign In →
                </Button>
              </div>
            </div>
          )}

          {/* 5. FORGOT PASSWORD (MOBILE OTP STEP 1) */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-foreground">Forgot Password? Reset via Mobile OTP</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Enter your registered mobile number and we will send a 6-digit OTP valid for 15 minutes.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <Label htmlFor="auth-registered-mobile-number" className="block text-xs font-semibold text-foreground">Registered Mobile Number</Label>
                  <span className="text-2xs font-semibold text-muted-foreground">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-muted-foreground" />
                    <Badge variant="soft" >
                      BD 880
                    </Badge>
                  </div>
                  <Input id="auth-registered-mobile-number"
                    type="tel"
                    required
                    maxLength={10}
                    value={phoneDigits}
                    onChange={handleMobileNumberChange}
                    placeholder="1712345678"
                    className="pl-28 font-mono"
                  />
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading || phoneDigits.length !== 10}
                size="lg" className="w-full"
              >
                <span>{loading ? 'Sending Reset OTP...' : 'Send Reset OTP'}</span>
                <ArrowRight data-icon="inline-end" />
              </Button>

              <Button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                variant="link" size="sm" className="w-full"
              >
                ← Back to Sign In
              </Button>
            </form>
          )}

          {/* 5B. FORGOT PASSWORD OTP VERIFICATION (STEP 2) */}
          {mode === 'forgot_otp' && (
            <OtpInputBoxes
              title="Verify Password Reset OTP"
              subtitle="Enter the 6-digit verification code sent to your registered mobile number."
              phoneMasked={otpPhoneMasked}
              expiresInMinutes={otpExpiresIn}
              initialCooldownSeconds={otpCooldown}
              loading={loading}
              resending={otpResending}
              errorMessage={null}
              successMessage={null}
              submitLabel="Verify OTP & Continue"
              onVerify={handleVerifyForgotPasswordOtp}
              onResend={() => handleResendOtp('password_reset')}
              onBack={() => {
                setMode('forgot');
                setErrorMessage(null);
                setSuccessMessage(null);
              }}
              backLabel="Change mobile number"
            />
          )}

          {/* 6. RESET PASSWORD VIEW (STEP 3) */}
          {mode === 'reset' && (
            <form onSubmit={handleResetPasswordSubmit} className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-foreground">Set New Password</h3>
                <p className="text-xs text-muted-foreground mt-1">
                  Choose a strong new password with uppercase, lowercase, and at least one number.
                </p>
              </div>

              {!otpResetToken && (
                <div>
                  <Label htmlFor="auth-reset-token" className="block text-xs font-semibold text-foreground mb-1">Reset Token</Label>
                  <Input id="auth-reset-token"
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste reset token"
                    className="font-mono"
                  />
                </div>
              )}

              <div>
                <Label htmlFor="auth-new-password" className="block text-xs font-semibold text-foreground mb-1">New Password</Label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input id="auth-new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="pl-10 pr-10"
                  />
                  <Button aria-label="Show or hide password"
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    variant="ghost" size="icon" className="absolute right-3.5 top-1/2 -translate-y-1/2"
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              <div>
                <Label htmlFor="auth-confirm-new-password" className="block text-xs font-semibold text-foreground mb-1">Confirm New Password</Label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <Input id="auth-confirm-new-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="pl-10 pr-10"
                  />
                  <Button aria-label="Show or hide password"
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    variant="ghost" size="icon" className="absolute right-3.5 top-1/2 -translate-y-1/2"
                  >
                    {showConfirmPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              <Button
                type="submit"
                disabled={loading || newPassword.length < 8 || newPassword !== confirmNewPassword}
                size="lg" className="w-full"
              >
                <span>{loading ? 'Updating Password...' : 'Save New Password'}</span>
                <ArrowRight data-icon="inline-end" />
              </Button>
            </form>
          )}
        </Card>

        {isRegistrationPage && (
          <aside className="relative hidden min-h-[720px] flex-col justify-between overflow-hidden bg-primary p-8 text-white lg:col-span-5 lg:flex xl:p-10">
            <div className="pointer-events-none absolute -right-24 -top-24 h-80 w-80 rounded-full border-[34px] border-white/10" />
            <div className="pointer-events-none absolute -bottom-28 -left-24 h-80 w-80 rounded-full border-[34px] border-white/10" />
            <div className="relative z-10">
              <span className="inline-flex items-center rounded-full border border-white/25 bg-white/10 px-4 py-1.5 text-xs font-semibold tracking-wide text-white/95">
                WELCOME TO AR MARKET BD
              </span>
              <h2 className="mt-8 max-w-sm text-3xl font-bold leading-tight xl:text-4xl">Join AR Market BD Today!</h2>
              <p className="mt-4 max-w-sm text-sm leading-6 text-white/85">
                Discover quality products, trusted sellers and a marketplace built around your needs.
              </p>
            </div>

            <div className="relative z-10 my-8 flex flex-1 items-center justify-center">
              <div className="relative flex h-64 w-64 items-center justify-center rounded-full border border-white/20 bg-white/10 shadow-2xl xl:h-72 xl:w-72">
                <div className="absolute inset-5 rounded-full border border-dashed border-white/30" />
                <div className="flex h-40 w-40 items-center justify-center rounded-[2rem] bg-white text-primary shadow-xl xl:h-48 xl:w-48">
                  <ShoppingBag className="h-24 w-24 stroke-[1.35]" />
                </div>
                <span className="absolute -right-2 top-10 rounded-2xl bg-white px-4 py-3 text-xs font-bold text-primary shadow-lg">Shop Smart</span>
                <span className="absolute -bottom-1 -left-3 rounded-2xl bg-warning px-4 py-3 text-xs font-bold text-warning-foreground shadow-lg">Great Deals</span>
              </div>
            </div>

            <div className="relative z-10 space-y-3">
              <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary"><ShieldCheck className="h-5 w-5" /></span>
                <div><p className="text-sm font-semibold">Trusted Sellers</p><p className="mt-0.5 text-xs text-white/75">Shop confidently from verified stores.</p></div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary"><ShoppingBag className="h-5 w-5" /></span>
                <div><p className="text-sm font-semibold">Everything in One Place</p><p className="mt-0.5 text-xs text-white/75">Explore retail, wholesale and import products.</p></div>
              </div>
              <div className="flex items-center gap-3 rounded-2xl border border-white/15 bg-white/10 p-3.5">
                <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-white text-primary"><Lock className="h-5 w-5" /></span>
                <div><p className="text-sm font-semibold">Secure Shopping</p><p className="mt-0.5 text-xs text-white/75">Your account and information stay protected.</p></div>
              </div>
              <p className="pt-3 text-center text-xs text-white/70">AR Market BD · Shop with confidence</p>
            </div>
          </aside>
        )}
      </div>
    </div>
  );
};

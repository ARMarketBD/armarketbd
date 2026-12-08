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
      const fullPhoneNumber = `+880${phoneDigits.trim()}`;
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
      const fullPhone = `+880${phoneDigits.trim()}`;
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

  return (
    <div className="py-12 px-4 sm:px-6 lg:px-8 max-w-6xl mx-auto">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Col: Security Architecture & Trust Banner */}
        <div className="lg:col-span-5 bg-gradient-to-br from-[#008080] to-[#005555] rounded-3xl p-8 text-white shadow-xl flex flex-col justify-between min-h-[460px]">
          <div>
            <div className="inline-flex items-center gap-2 px-3 py-1 bg-white/10 backdrop-blur-xs rounded-full text-xs font-semibold text-teal-100 mb-6 border border-white/20">
              <ShieldCheck className="w-4 h-4 text-teal-200" />
              <span>Production Security Architecture</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold font-display leading-tight mb-4">
              Secure Multi-Vendor Authentication System
            </h1>
            <p className="text-teal-100 text-xs sm:text-sm leading-relaxed mb-6">
              AR Market BD protects buyers, wholesalers, and international importers with pure HTTP-Only cookie security, eliminating XSS vulnerabilities and securing high-value transactions.
            </p>

            <div className="space-y-3.5 text-xs text-teal-50">
              <div className="flex items-start gap-3 p-3 bg-white/10 rounded-2xl border border-white/10">
                <ShieldCheck className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-white">Dual-Token Cookie Protection</h4>
                  <p className="text-[11px] text-teal-100">
                    15-minute Access Token & 7-day SHA-256 hashed Refresh Token stored strictly in HTTP-Only, SameSite=Strict cookies.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-white/10 rounded-2xl border border-white/10">
                <KeyRound className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-white">Two-Factor Authentication (TOTP)</h4>
                  <p className="text-[11px] text-teal-100">
                    Industry standard speakeasy TOTP verification compatible with Google Authenticator and Authy.
                  </p>
                </div>
              </div>

              <div className="flex items-start gap-3 p-3 bg-white/10 rounded-2xl border border-white/10">
                <Lock className="w-5 h-5 text-teal-300 shrink-0 mt-0.5" />
                <div>
                  <h4 className="font-bold text-white">Anti-CSRF & Bcrypt Hashing</h4>
                  <p className="text-[11px] text-teal-100">
                    Bcrypt password hashing with cost factor 12 and double-submit Anti-CSRF header verification.
                  </p>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-8 pt-6 border-t border-white/15 flex items-center justify-between text-xs text-teal-200">
            <span>AR Market BD Engine</span>
            <span className="text-[11px] text-teal-300/80">Secure SSL Protected</span>
          </div>
        </div>

        {/* Right Col: Interactive Auth Form Card */}
        <div className="lg:col-span-7 bg-white rounded-3xl p-4 sm:p-8 md:p-10 shadow-xl border border-slate-200/80">
          {/* Tabs header */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between border-b border-slate-100 pb-3 sm:pb-4 mb-6 gap-3">
            <div className="flex items-center gap-3 sm:gap-4 overflow-x-auto no-scrollbar pb-1 sm:pb-0">
              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className={`text-sm font-bold pb-2 -mb-4 transition-colors cursor-pointer ${
                  mode === 'login' || mode === '2fa'
                    ? 'text-[#008080] border-b-2 border-[#008080]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Sign In
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className={`text-sm font-bold pb-2 -mb-4 transition-colors cursor-pointer ${
                  mode === 'register' || mode === 'register_otp'
                    ? 'text-[#008080] border-b-2 border-[#008080]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Create Account
              </button>
              <button
                type="button"
                onClick={() => {
                  setMode('verify');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className={`text-sm font-bold pb-2 -mb-4 transition-colors cursor-pointer ${
                  mode === 'verify'
                    ? 'text-[#008080] border-b-2 border-[#008080]'
                    : 'text-slate-500 hover:text-slate-800'
                }`}
              >
                Verify Email
              </button>
            </div>

            <button
              type="button"
              onClick={onNavigateHome}
              className="text-xs text-slate-400 hover:text-slate-700 cursor-pointer"
            >
              Back to Home
            </button>
          </div>

          {/* Feedback banners */}
          {errorMessage && (
            <div className="mb-5 p-3.5 bg-rose-50 border border-rose-200 text-rose-800 rounded-2xl text-xs flex items-start gap-2.5 animate-in fade-in">
              <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold">Authentication Notice</p>
                <p className="text-[11px] text-rose-700 mt-0.5">{errorMessage}</p>
              </div>
            </div>
          )}

          {successMessage && (
            <div className="mb-5 p-3.5 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-2xl text-xs flex items-start gap-2.5 animate-in fade-in">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <div className="flex-1">
                <p className="font-bold">Success</p>
                <p className="text-[11px] text-emerald-700 mt-0.5">{successMessage}</p>
              </div>
            </div>
          )}

          {/* 1. LOGIN VIEW */}
          {mode === 'login' && (
            <form onSubmit={handleLoginSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="alex@armarketbd.com"
                    className="w-full pl-10 pr-3 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Password</label>
                  <button
                    type="button"
                    onClick={() => {
                      setMode('forgot');
                      setErrorMessage(null);
                      setSuccessMessage(null);
                    }}
                    className="text-xs font-semibold text-[#008080] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-10 pr-10 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <span>{loading ? 'Authenticating...' : 'Sign In to Account'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* 2. 2FA TOTP LOGIN VIEW */}
          {mode === '2fa' && (
            <form onSubmit={handle2FASubmit} className="space-y-4">
              <div className="p-4 bg-teal-50 rounded-2xl border border-teal-100 text-xs text-teal-900">
                <h4 className="font-bold flex items-center gap-1.5 mb-1">
                  <KeyRound className="w-4 h-4 text-[#008080]" />
                  Two-Factor Authentication Code Required
                </h4>
                <p className="text-[11px] text-teal-700">
                  Open your <strong>Google Authenticator</strong> or compatible TOTP app and enter the active 6-digit verification code.
                </p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  6-Digit Authenticator Code
                </label>
                <input
                  type="text"
                  maxLength={6}
                  required
                  autoFocus
                  value={totpCode}
                  onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="000000"
                  className="w-full py-3.5 text-xl font-mono text-center tracking-widest bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={loading || totpCode.length !== 6}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <span>{loading ? 'Verifying TOTP Code...' : 'Verify & Continue'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setTotpCode('');
                }}
                className="w-full text-center text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
              >
                ← Return to standard sign in
              </button>
            </form>
          )}

          {/* 3. REGISTER VIEW */}
          {mode === 'register' && (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="e.g. Alex Henderson"
                    className="w-full pl-10 pr-3 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full pl-10 pr-3 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Mobile Number</label>
                  <span className="text-[10px] font-semibold text-slate-400">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-slate-400" />
                    <span className="text-xs font-extrabold text-[#008080] bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                      BD +880
                    </span>
                  </div>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={phoneDigits}
                    onChange={handleMobileNumberChange}
                    placeholder="1712345678"
                    className="w-full pl-28 pr-3 py-3 text-xs font-mono font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">Prefix +880 is locked. Type remaining 10 digits (e.g. 1712345678).</p>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Set Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Choose secure password"
                    className="w-full pl-10 pr-10 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {/* Password Criteria */}
                <div className="mt-2 grid grid-cols-2 gap-1.5 text-[11px] text-slate-500">
                  <span className={`flex items-center gap-1 ${hasMinLength ? 'text-emerald-600 font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 8+ Characters
                  </span>
                  <span className={`flex items-center gap-1 ${hasUppercase ? 'text-emerald-600 font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 1 Uppercase Letter
                  </span>
                  <span className={`flex items-center gap-1 ${hasLowercase ? 'text-emerald-600 font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 1 Lowercase Letter
                  </span>
                  <span className={`flex items-center gap-1 ${hasNumber ? 'text-emerald-600 font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 1 Number
                  </span>
                  <span className={`flex items-center gap-1 col-span-2 ${hasSpecialChar ? 'text-emerald-600 font-bold' : ''}`}>
                    <CheckCircle2 className="w-3.5 h-3.5" /> 1 Special Character (@, #, $, %, etc.)
                  </span>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm secure password"
                    className="w-full pl-10 pr-10 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || !isPasswordValid}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <span>{loading ? 'Sending Verification OTP...' : 'Verify & Register'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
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
              <div className="w-16 h-16 rounded-2xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto shadow-sm">
                <CheckCircle2 className="w-8 h-8 text-[#008080]" />
              </div>

              <div>
                <h3 className="text-lg font-bold text-slate-900 font-display">Email Verification Status</h3>
                <p className="text-xs text-slate-500 max-w-sm mx-auto mt-1">
                  Validate your email to activate full wholesale order capabilities and secure buyer protection.
                </p>
              </div>

              <div className="bg-slate-50 p-4 rounded-2xl border border-slate-200 text-left space-y-3">
                <label className="block text-xs font-semibold text-slate-700">Enter Verification Token:</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste 64-character verification token"
                    className="flex-1 px-3 py-2 text-xs font-mono bg-white border border-slate-300 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                  <button
                    type="button"
                    onClick={() => handleVerifyToken(tokenInput)}
                    disabled={loading || !tokenInput.trim()}
                    className="px-4 py-2 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {loading ? 'Verifying...' : 'Verify Now'}
                  </button>
                </div>
              </div>

              <div className="pt-2 flex items-center justify-center text-xs">
                <button
                  type="button"
                  onClick={() => setMode('login')}
                  className="font-medium text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Go to Sign In →
                </button>
              </div>
            </div>
          )}

          {/* 5. FORGOT PASSWORD (MOBILE OTP STEP 1) */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotPasswordSubmit} className="space-y-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900">Forgot Password? Reset via Mobile OTP</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Enter your registered mobile number and we will send a 6-digit OTP valid for 15 minutes.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Registered Mobile Number</label>
                  <span className="text-[10px] font-semibold text-slate-400">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-slate-400" />
                    <span className="text-xs font-extrabold text-[#008080] bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
                      BD +880
                    </span>
                  </div>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={phoneDigits}
                    onChange={handleMobileNumberChange}
                    placeholder="1712345678"
                    className="w-full pl-28 pr-3 py-3 text-xs font-mono font-semibold text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || phoneDigits.length !== 10}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <span>{loading ? 'Sending Reset OTP...' : 'Send Reset OTP'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onClick={() => {
                  setMode('login');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="w-full text-center text-xs text-[#008080] font-semibold hover:underline cursor-pointer"
              >
                ← Back to Sign In
              </button>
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
                <h3 className="text-sm font-bold text-slate-900">Set New Password</h3>
                <p className="text-xs text-slate-500 mt-1">
                  Choose a strong new password with uppercase, lowercase, and at least one number.
                </p>
              </div>

              {!otpResetToken && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Reset Token</label>
                  <input
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste reset token"
                    className="w-full px-3 py-2.5 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="w-full pl-10 pr-10 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full pl-10 pr-10 py-3 text-xs bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || newPassword.length < 8 || newPassword !== confirmNewPassword}
                className="w-full inline-flex items-center justify-center gap-2 py-3.5 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <span>{loading ? 'Updating Password...' : 'Save New Password'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
};

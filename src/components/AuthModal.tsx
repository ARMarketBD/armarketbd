import React, { useState, useEffect } from 'react';
import {
  X,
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
  Phone,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { authApi } from '../services/authApi';
import { OtpInputBoxes } from './OtpInputBoxes';

interface AuthModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (user: { name: string; email: string; role: string; business_type?: string }) => void;
  onOpenMailbox?: () => void;
  initialMode?: 'signin' | 'register' | 'forgot' | 'reset' | 'verify';
  initialToken?: string;
}

export const AuthModal: React.FC<AuthModalProps> = ({
  isOpen,
  onClose,
  onSuccess,
  onOpenMailbox,
  initialMode = 'signin',
  initialToken = '',
}) => {
  const { user, login, login2FA, register, verifyRegistrationOtp, resendOtp, verifyEmail } = useAuth();

  useEffect(() => {
    if (isOpen && user) {
      onClose();
    }
  }, [isOpen, user, onClose]);

  const [mode, setMode] = useState<'signin' | 'register' | 'register_otp' | '2fa' | 'forgot' | 'forgot_otp' | 'reset' | 'verify'>(initialMode);
  const [role, setRole] = useState<'buyer' | 'seller'>('buyer');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [isPasswordHintOpen, setIsPasswordHintOpen] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [newPassword, setNewPassword] = useState('');
  const [confirmNewPassword, setConfirmNewPassword] = useState('');
  const [tokenInput, setTokenInput] = useState(initialToken);

  // OTP state
  const [otpPhone, setOtpPhone] = useState('');
  const [otpPhoneMasked, setOtpPhoneMasked] = useState('');
  const [otpExpiresIn, setOtpExpiresIn] = useState(15);
  const [otpCooldown, setOtpCooldown] = useState(60);
  const [otpResending, setOtpResending] = useState(false);
  const [otpResetToken, setOtpResetToken] = useState('');

  // 2FA login state
  const [temp2FAToken, setTemp2FAToken] = useState('');
  const [totpCode, setTotpCode] = useState('');

  // Status & feedback state
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  // Reset or initialize when modal opens or initialMode changes
  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setTokenInput(initialToken);
      setErrorMessage(null);
      setSuccessMessage(null);
      setTotpCode('');
      setTemp2FAToken('');
      setPhoneDigits('');
      setConfirmPassword('');
      setConfirmNewPassword('');
      setOtpPhone('');
      setOtpPhoneMasked('');
      setOtpResetToken('');

      if (initialMode === 'verify' && initialToken) {
        handleAutoVerify(initialToken);
      }
    }
  }, [isOpen, initialMode, initialToken]);

  // Dynamic detection for Email vs Phone login input
  const isPhoneInput = React.useMemo(() => {
    const trimmed = (email || '').trim();
    if (!trimmed) return false;
    if (trimmed.includes('@')) return false;
    return /^[+]?[\d\s\-()]+$/.test(trimmed) && trimmed.replace(/\D/g, '').length >= 3;
  }, [email]);

  if (!isOpen) return null;

  // Auto-verify if opened with token
  const handleAutoVerify = async (tok: string) => {
    setLoading(true);
    setErrorMessage(null);
    setSuccessMessage(null);
    try {
      const res = await verifyEmail(tok.trim());
      if (res.success) {
        setSuccessMessage(res.message || 'Email verified successfully! You have full access to wholesale & retail trading.');
      } else {
        setErrorMessage(res.error || 'Verification token is invalid or expired.');
      }
    } catch {
      setErrorMessage('Network error during email verification.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Login submission
  const handleLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);
    setLoading(true);

    try {
      const res = await login({ email, password });
      if (res.require2FA && res.tempToken) {
        // Prompt for 6-digit TOTP code
        setTemp2FAToken(res.tempToken);
        setMode('2fa');
        setSuccessMessage('Two-Factor Authentication is active. Enter your 6-digit code from Google Authenticator.');
      } else if (res.success && res.user) {
        onSuccess(res.user);
        onClose();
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
      setErrorMessage('Unable to connect to authentication service.');
    } finally {
      setLoading(false);
    }
  };

  // Handle 2FA submission during login
  const handle2FALogin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!totpCode.trim() || !temp2FAToken) return;

    setErrorMessage(null);
    setLoading(true);

    try {
      const res = await login2FA(temp2FAToken, totpCode.trim());
      if (res.success && res.user) {
        onSuccess(res.user);
        onClose();
      } else {
        setErrorMessage(res.error || 'Invalid 2FA code. Please check your authenticator app.');
      }
    } catch {
      setErrorMessage('Verification failed.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Registration submission
  const handleRegister = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    // 1. Enforce all password requirements before registration
    if (!isPasswordValid) {
      setIsPasswordHintOpen(true);
      setErrorMessage('Please meet all password requirements before continuing.');
      return;
    }

    // 2. Password Match Validation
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

    // 3. Mobile Number Validation (10 digits required)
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
      } else if (res.success && res.user) {
        onSuccess(res.user);
        onClose();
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
        onSuccess(res.user);
        onClose();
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
        setSuccessMessage(res.message || 'A new OTP has been dispatched.');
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

  // Handle Forgot Password submission via Mobile OTP
  const handleForgotPassword = async (e: React.FormEvent) => {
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
        setErrorMessage(res.error || 'Failed to send reset OTP.');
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
        setSuccessMessage(res.message || 'OTP verified! Enter your new password.');
        setMode('reset');
      } else {
        setErrorMessage(res.error || 'Invalid or expired OTP.');
      }
    } catch {
      setErrorMessage('Network error verifying OTP.');
    } finally {
      setLoading(false);
    }
  };

  // Handle Reset Password submission
  const handleResetPassword = async (e: React.FormEvent) => {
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
        setSuccessMessage(res.message || 'Password reset successful! You can now sign in.');
        setTimeout(() => {
          setMode('signin');
          setPassword('');
        }, 1500);
      } else {
        setErrorMessage(res.error || 'Failed to reset password. Session may have expired.');
      }
    } catch {
      setErrorMessage('Error resetting password.');
    } finally {
      setLoading(false);
    }
  };

  // Password requirements check for registration
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[^\w\s]|_/.test(password);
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
    <div className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4">
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-slate-950/65 backdrop-blur-xs transition-opacity"
        onClick={onClose}
      />

      {/* Modal Container */}
      <div className={`relative w-full ${mode === 'register' ? 'max-w-5xl md:flex-row p-0' : 'max-w-md flex-col p-4 sm:p-7'} bg-white rounded-2xl shadow-2xl overflow-hidden z-10 animate-in zoom-in-95 duration-200 flex max-h-[94vh]`}>
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-slate-700 hover:bg-slate-100 rounded-lg transition-colors cursor-pointer"
        >
          <X className="w-5 h-5" />
        </button>

        {mode === 'register' && (
          <aside className="relative hidden md:flex md:w-[40%] shrink-0 flex-col justify-between overflow-hidden bg-gradient-to-br from-[#006b68] via-[#008080] to-[#075e5b] p-8 text-white">
            <div className="pointer-events-none absolute -right-20 -top-20 h-64 w-64 rounded-full border-[28px] border-white/10" />
            <div className="pointer-events-none absolute -bottom-24 -left-16 h-72 w-72 rounded-full bg-white/10" />
            <div className="relative z-10">
              <div className="mb-10 flex items-center gap-3">
                <div className="flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#008080] shadow-lg">
                  <ShoppingBag className="h-7 w-7" />
                </div>
                <div>
                  <p className="text-xl font-black tracking-tight">AR Market BD</p>
                  <p className="text-[10px] font-semibold tracking-[0.18em] text-teal-100">SHOP SMART · LIVE BETTER</p>
                </div>
              </div>
              <p className="mb-2 text-sm font-semibold text-teal-100">WELCOME TO</p>
              <h2 className="text-3xl font-black leading-tight">AR Market BD</h2>
              <p className="mt-4 max-w-xs text-sm leading-6 text-teal-50">Create your account and enjoy a smarter, safer shopping experience.</p>
            </div>
            <div className="relative z-10 my-8 flex items-center justify-center">
              <div className="flex h-48 w-48 items-center justify-center rounded-full border border-white/20 bg-white/10 shadow-2xl backdrop-blur-sm">
                <ShoppingBag className="h-28 w-28 stroke-[1.2] text-white drop-shadow-lg" />
                <span className="absolute right-7 top-5 flex h-12 w-12 items-center justify-center rounded-2xl bg-white text-[#008080] shadow-lg"><CheckCircle2 className="h-7 w-7" /></span>
              </div>
            </div>
            <div className="relative z-10 space-y-4">
              <div className="flex items-center gap-3"><ShieldCheck className="h-5 w-5 text-teal-100" /><span className="text-sm font-semibold">Secure &amp; Safe Shopping</span></div>
              <div className="flex items-center gap-3"><ShoppingBag className="h-5 w-5 text-teal-100" /><span className="text-sm font-semibold">Easy Retail &amp; Wholesale Shopping</span></div>
              <div className="flex items-center gap-3"><CheckCircle2 className="h-5 w-5 text-teal-100" /><span className="text-sm font-semibold">Trusted Marketplace Support</span></div>
            </div>
          </aside>
        )}

        <div className={mode === 'register' ? 'flex min-w-0 flex-1 flex-col overflow-y-auto p-4 sm:p-7' : 'contents'}>
        {/* Modal Header */}
        <div className="text-center mb-4 shrink-0">
          <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto mb-2 shadow-xs">
            {mode === '2fa' || mode === 'register_otp' || mode === 'forgot_otp' ? (
              <KeyRound className="w-6 h-6 text-[#008080]" />
            ) : mode === 'forgot' || mode === 'reset' ? (
              <Lock className="w-6 h-6 text-[#008080]" />
            ) : mode === 'verify' ? (
              <CheckCircle2 className="w-6 h-6 text-[#008080]" />
            ) : (
              <Store className="w-6 h-6 text-[#008080]" />
            )}
          </div>
          <h2 className="text-xl font-bold text-slate-900 font-display">
            {mode === 'signin' && 'Sign In to Your Account'}
            {mode === 'register' && 'Create AR Market BD Account'}
            {mode === 'register_otp' && 'Verify Mobile Number'}
            {mode === '2fa' && 'Two-Factor Authentication'}
            {mode === 'forgot' && 'Reset Password via Mobile OTP'}
            {mode === 'forgot_otp' && 'Verify Reset OTP'}
            {mode === 'reset' && 'Create New Password'}
            {mode === 'verify' && 'Email Verification Status'}
          </h2>
          <p className="text-xs text-slate-500 mt-1">
            {mode === 'signin' && 'Access multi-vendor wholesale orders, retail shopping & vendor tools'}
            {mode === 'register' && 'Join thousands of verified retail and wholesale trade partners'}
            {mode === 'register_otp' && 'Enter the 6-digit SMS code to activate your new account'}
            {mode === '2fa' && 'Enter the 6-digit TOTP code generated by Google Authenticator'}
            {mode === 'forgot' && 'Enter your registered mobile number to receive a 6-digit reset OTP'}
            {mode === 'forgot_otp' && 'Verify the 6-digit SMS code sent to your mobile number'}
            {mode === 'reset' && 'Choose a strong password with at least 8 characters'}
            {mode === 'verify' && 'Confirming your account email address for marketplace access'}
          </p>
        </div>

        {/* Error / Success Feedback Alerts */}
        {errorMessage && (
          <div className="mb-3.5 p-3 bg-rose-50 border border-rose-200 text-rose-800 rounded-xl text-xs flex items-start gap-2 animate-in fade-in duration-150">
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <span className="flex-1">{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-3.5 p-3 bg-emerald-50 border border-emerald-200 text-emerald-800 rounded-xl text-xs flex items-start gap-2 animate-in fade-in duration-150">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
            <div className="flex-1">
              <span>{successMessage}</span>
            </div>
          </div>
        )}

        {/* Scrollable Form Body */}
        <div className="flex-1 overflow-y-auto pr-1">
          {/* 1. SIGN IN FORM */}
          {mode === 'signin' && (
            <form onSubmit={handleLogin} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Email Address or Phone Number
                </label>
                <div className="relative">
                  {isPhoneInput ? (
                    <Phone className="w-4 h-4 text-[#008080] absolute left-3 top-1/2 -translate-y-1/2 transition-colors animate-in fade-in duration-150" />
                  ) : (
                    <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 transition-colors animate-in fade-in duration-150" />
                  )}
                  <input
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email or phone number"
                    className="w-full pl-9 pr-3 py-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white transition-all"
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
                    className="text-[11px] font-semibold text-[#008080] hover:underline cursor-pointer"
                  >
                    Forgot password?
                  </button>
                </div>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="w-full pl-9 pr-10 py-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={loading}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* 2. 2FA STEP DURING LOGIN */}
          {mode === '2fa' && (
            <form onSubmit={handle2FALogin} className="space-y-4">
              <div className="p-3 bg-teal-50 rounded-xl border border-teal-100 text-xs text-teal-900">
                <p className="font-semibold flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-[#008080]" />
                  Two-Factor Security Verification
                </p>
                <p className="text-[11px] text-teal-700 mt-1">
                  Enter the 6-digit TOTP code from your Google Authenticator or Authy app.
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
                  className="w-full px-3 py-3 text-lg font-mono text-center tracking-widest bg-slate-50 border border-slate-300 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                />
              </div>

              <button
                type="submit"
                disabled={loading || totpCode.length !== 6}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <span>{loading ? 'Verifying 2FA...' : 'Verify & Sign In'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="text-center">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setTotpCode('');
                  }}
                  className="text-xs text-slate-500 hover:text-slate-800 cursor-pointer"
                >
                  ← Back to standard sign in
                </button>
              </div>
            </form>
          )}

          {/* 3. REGISTER FORM */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Full Name</label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Henderson"
                    className="w-full pl-9 pr-3 py-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Email Address</label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="w-full pl-9 pr-3 py-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Mobile Number</label>
                  <span className="text-[10px] font-semibold text-slate-400">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-slate-400" />
                    <span className="text-[11px] font-extrabold text-[#008080] bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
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
                    className="w-full pl-24 pr-3 py-2.5 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
                <p className="text-[10px] text-slate-500 mt-0.5">Prefix +880 is locked. Type remaining 10 digits (e.g. 1712345678).</p>
              </div>

              <div className="relative">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Set Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onFocus={() => setIsPasswordHintOpen(!isPasswordValid)}
                    onBlur={() => setIsPasswordHintOpen(false)}
                    onChange={(e) => {
                      setPassword(e.target.value);
                      setIsPasswordHintOpen(!(
                        e.target.value.length >= 8 &&
                        /[A-Z]/.test(e.target.value) &&
                        /[a-z]/.test(e.target.value) &&
                        /[0-9]/.test(e.target.value) &&
                        /[^\w\s]|_/.test(e.target.value)
                      ));
                    }}
                    placeholder="Create secure password"
                    aria-describedby="registration-password-requirements"
                    className="w-full pl-9 pr-10 py-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>

                {isPasswordHintOpen && !isPasswordValid && (
                  <div
                    id="registration-password-requirements"
                    role="status"
                    className="absolute left-0 top-full z-30 mt-2 w-full max-w-[290px] rounded-xl border border-[#008080]/25 bg-white p-3 shadow-xl animate-in fade-in slide-in-from-top-1 duration-150"
                  >
                    <p className="mb-2 text-[11px] font-bold text-slate-800">Password must include:</p>
                    <div className="space-y-1.5 text-[11px]">
                      {[
                        { valid: hasMinLength, label: 'At least 8 characters' },
                        { valid: hasUppercase, label: '1 uppercase letter (A–Z)' },
                        { valid: hasLowercase, label: '1 lowercase letter (a–z)' },
                        { valid: hasNumber, label: '1 number (0–9)' },
                        { valid: hasSpecialChar, label: '1 special character (@, #, $, %, etc.)' },
                      ].map((rule) => (
                        <div key={rule.label} className={`flex items-center gap-2 ${rule.valid ? 'text-emerald-600' : 'text-rose-600'}`}>
                          <span className="flex h-4 w-4 shrink-0 items-center justify-center rounded-full border text-[10px] font-bold">
                            {rule.valid ? '✓' : '✕'}
                          </span>
                          <span>{rule.label}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm secure password"
                    className="w-full pl-9 pr-10 py-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div className="pt-1">
                <button
                  type="submit"
                  disabled={loading || !isPasswordValid}
                  className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
                >
                  <span>{loading ? 'Sending Verification OTP...' : 'Verify & Register'}</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </form>
          )}

          {/* 3B. REGISTER OTP VERIFICATION */}
          {mode === 'register_otp' && (
            <OtpInputBoxes
              title="Verify Your Mobile Number"
              subtitle="Enter the 6-digit SMS OTP code to activate your account."
              phoneMasked={otpPhoneMasked}
              expiresInMinutes={otpExpiresIn}
              initialCooldownSeconds={otpCooldown}
              loading={loading}
              resending={otpResending}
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

          {/* 4. FORGOT PASSWORD FORM (MOBILE OTP) */}
          {mode === 'forgot' && (
            <form onSubmit={handleForgotPassword} className="space-y-3.5">
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-semibold text-slate-700">Registered Mobile Number</label>
                  <span className="text-[10px] font-semibold text-slate-400">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-slate-400" />
                    <span className="text-[11px] font-extrabold text-[#008080] bg-teal-50 px-1.5 py-0.5 rounded border border-teal-200">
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
                    className="w-full pl-24 pr-3 py-2.5 text-xs font-mono text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080] focus:bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || phoneDigits.length !== 10}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <span>{loading ? 'Sending Reset OTP...' : 'Send Reset OTP'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  className="text-xs text-[#008080] font-semibold hover:underline cursor-pointer"
                >
                  ← Back to Sign In
                </button>
              </div>
            </form>
          )}

          {/* 4B. FORGOT PASSWORD OTP VERIFICATION */}
          {mode === 'forgot_otp' && (
            <OtpInputBoxes
              title="Verify Password Reset OTP"
              subtitle="Enter the 6-digit verification code sent via SMS."
              phoneMasked={otpPhoneMasked}
              expiresInMinutes={otpExpiresIn}
              initialCooldownSeconds={otpCooldown}
              loading={loading}
              resending={otpResending}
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

          {/* 5. RESET PASSWORD FORM */}
          {mode === 'reset' && (
            <form onSubmit={handleResetPassword} className="space-y-3.5">
              {!otpResetToken && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Reset Token</label>
                  <input
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste reset token here"
                    className="w-full px-3 py-2 text-xs font-mono bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="w-full pl-9 pr-10 py-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Confirm New Password</label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="w-full pl-9 pr-10 py-2.5 text-xs text-slate-800 bg-slate-50 border border-slate-200 rounded-xl focus:outline-none focus:border-[#008080]"
                  />
                  <button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                  >
                    {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={loading || newPassword.length < 8 || newPassword !== confirmNewPassword}
                className="w-full inline-flex items-center justify-center gap-2 py-3 px-4 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50"
              >
                <span>{loading ? 'Updating Password...' : 'Save New Password'}</span>
                <ArrowRight className="w-4 h-4" />
              </button>
            </form>
          )}

          {/* 6. VERIFY EMAIL VIEW */}
          {mode === 'verify' && (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 rounded-xl bg-teal-50 text-[#008080] flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6 text-[#008080]" />
              </div>

              <div>
                <h4 className="text-xs font-bold text-slate-800">Email Verification</h4>
                <p className="text-[11px] text-slate-500 mt-0.5">
                  Confirm your email token to unlock B2B wholesale pricing and verified trade badges.
                </p>
              </div>

              <div className="bg-slate-50 p-3 rounded-xl border border-slate-200 text-left space-y-2">
                <label className="block text-[11px] font-semibold text-slate-700">Verification Token:</label>
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste verification token"
                    className="flex-1 px-2.5 py-1.5 text-xs font-mono bg-white border border-slate-300 rounded-lg focus:outline-none focus:border-[#008080]"
                  />
                  <button
                    type="button"
                    onClick={() => handleAutoVerify(tokenInput)}
                    disabled={loading || !tokenInput.trim()}
                    className="px-3 py-1.5 text-xs font-bold text-white bg-[#008080] hover:bg-[#006666] rounded-lg transition-all cursor-pointer disabled:opacity-50 shrink-0"
                  >
                    {loading ? 'Verifying...' : 'Verify'}
                  </button>
                </div>
              </div>

              <div className="pt-1 flex items-center justify-center gap-3 text-xs">
                <button
                  type="button"
                  onClick={() => setMode('signin')}
                  className="font-semibold text-slate-600 hover:text-slate-900 cursor-pointer"
                >
                  Proceed to Sign In →
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Toggle Mode Footer */}
        <div className="mt-3 pt-3 border-t border-slate-100 text-center text-xs text-slate-500 shrink-0">
          {mode === 'signin' && (
            <span>
              Don't have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="font-bold text-[#008080] hover:underline cursor-pointer"
              >
                Create one now
              </button>
            </span>
          )}

          {mode === 'register' && (
            <span>
              Already have an account?{' '}
              <button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                className="font-bold text-[#008080] hover:underline cursor-pointer"
              >
                Sign In
              </button>
            </span>
          )}
        </div>

        {/* Security Badge Footer */}
        <div className="mt-2.5 py-1.5 px-3 bg-slate-50 rounded-xl border border-slate-100 flex items-center justify-center gap-1.5 text-[10px] text-slate-400 shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-[#008080]" />
          <span>HTTP-Only Dual JWTs · SameSite=Strict · Anti-CSRF Protected</span>
        </div>
        </div>
      </div>
    </div>
  );
};

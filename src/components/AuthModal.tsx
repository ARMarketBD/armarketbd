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
import { Button } from './ui/button';
import { Input } from './ui/input';
import { Dialog, DialogContent, DialogTitle } from './ui/dialog';
import { Badge } from './ui/badge';
import { Label } from './ui/label';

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
    <Dialog open onOpenChange={(open) => !open && onClose()}>
      <DialogContent
        showCloseButton={false}
        aria-describedby={undefined}
        className="sm:max-w-md overflow-hidden p-4 sm:p-7 flex flex-col max-h-[94vh] gap-0"
      >
        <Button aria-label="Close"
          type="button"
          onClick={onClose}
          variant="ghost" size="icon-sm" className="absolute top-4 right-4"
        >
          <X />
        </Button>

        {/* Modal Header */}
        <div className="text-center mb-4 shrink-0">
          <div className="w-12 h-12 rounded-xl bg-primary/8 text-primary flex items-center justify-center mx-auto mb-2 shadow-xs">
            {mode === '2fa' || mode === 'register_otp' || mode === 'forgot_otp' ? (
              <KeyRound className="w-6 h-6 text-primary" />
            ) : mode === 'forgot' || mode === 'reset' ? (
              <Lock className="w-6 h-6 text-primary" />
            ) : mode === 'verify' ? (
              <CheckCircle2 className="w-6 h-6 text-primary" />
            ) : (
              <Store className="w-6 h-6 text-primary" />
            )}
          </div>
          <DialogTitle className="text-xl font-bold text-foreground font-display">
            {mode === 'signin' && 'Sign In to Your Account'}
            {mode === 'register' && 'Create AR Market BD Account'}
            {mode === 'register_otp' && 'Verify Mobile Number'}
            {mode === '2fa' && 'Two-Factor Authentication'}
            {mode === 'forgot' && 'Reset Password via Mobile OTP'}
            {mode === 'forgot_otp' && 'Verify Reset OTP'}
            {mode === 'reset' && 'Create New Password'}
            {mode === 'verify' && 'Email Verification Status'}
          </DialogTitle>
          <p className="text-xs text-muted-foreground mt-1">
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
          <div className="mb-3.5 p-3 bg-destructive/8 border border-destructive/30 text-destructive rounded-xl text-xs flex items-start gap-2 animate-in fade-in duration-150">
            <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
            <span className="flex-1">{errorMessage}</span>
          </div>
        )}

        {successMessage && (
          <div className="mb-3.5 p-3 bg-success/8 border border-success/30 text-success rounded-xl text-xs flex items-start gap-2 animate-in fade-in duration-150">
            <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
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
                <Label htmlFor="auth-email-address-or-phone" className="block text-xs font-semibold text-foreground mb-1">
                  Email Address or Phone Number
                </Label>
                <div className="relative">
                  {isPhoneInput ? (
                    <Phone className="w-4 h-4 text-primary absolute left-3 top-1/2 -translate-y-1/2 transition-colors animate-in fade-in duration-150" />
                  ) : (
                    <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2 transition-colors animate-in fade-in duration-150" />
                  )}
                  <Input id="auth-email-address-or-phone"
                    type="text"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Enter your email or phone number"
                    className="pl-9"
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
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="••••••••"
                    className="pl-9 pr-10"
                  />
                  <Button aria-label="Show or hide password"
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    variant="ghost" size="icon" className="absolute right-3 top-1/2 -translate-y-1/2"
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              <div className="pt-1">
                <Button
                  type="submit"
                  disabled={loading}
                  size="lg" className="w-full"
                >
                  <span>{loading ? 'Authenticating...' : 'Sign In'}</span>
                  <ArrowRight data-icon="inline-end" />
                </Button>
              </div>
            </form>
          )}

          {/* 2. 2FA STEP DURING LOGIN */}
          {mode === '2fa' && (
            <form onSubmit={handle2FALogin} className="space-y-4">
              <div className="p-3 bg-primary/8 rounded-xl border border-primary/20 text-xs text-primary">
                <p className="font-semibold flex items-center gap-1.5">
                  <KeyRound className="w-3.5 h-3.5 text-primary" />
                  Two-Factor Security Verification
                </p>
                <p className="text-2xs text-primary mt-1">
                  Enter the 6-digit TOTP code from your Google Authenticator or Authy app.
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
                <span>{loading ? 'Verifying 2FA...' : 'Verify & Sign In'}</span>
                <ArrowRight data-icon="inline-end" />
              </Button>

              <div className="text-center">
                <Button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setTotpCode('');
                  }}
                  variant="ghost" size="sm"
                >
                  ← Back to standard sign in
                </Button>
              </div>
            </form>
          )}

          {/* 3. REGISTER FORM */}
          {mode === 'register' && (
            <form onSubmit={handleRegister} className="space-y-3.5">
              <div>
                <Label htmlFor="auth-full-name" className="block text-xs font-semibold text-foreground mb-1">Full Name</Label>
                <div className="relative">
                  <User className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input id="auth-full-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="Alex Henderson"
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <Label htmlFor="auth-email-address" className="block text-xs font-semibold text-foreground mb-1">Email Address</Label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input id="auth-email-address"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@company.com"
                    className="pl-9"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <Label htmlFor="auth-mobile-number" className="block text-xs font-semibold text-foreground">Mobile Number</Label>
                  <span className="text-2xs font-semibold text-muted-foreground">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-muted-foreground" />
                    <Badge variant="soft" >
                      BD +880
                    </Badge>
                  </div>
                  <Input id="auth-mobile-number"
                    type="tel"
                    required
                    maxLength={10}
                    value={phoneDigits}
                    onChange={handleMobileNumberChange}
                    placeholder="1712345678"
                    className="pl-24 font-mono"
                  />
                </div>
                <p className="text-2xs text-muted-foreground mt-0.5">Prefix +880 is locked. Type remaining 10 digits (e.g. 1712345678).</p>
              </div>

              <div>
                <Label htmlFor="auth-set-password" className="block text-xs font-semibold text-foreground mb-1">Set Password</Label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input id="auth-set-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Create secure password"
                    className="pl-9 pr-10"
                  />
                  <Button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    variant="ghost" size="icon" className="absolute right-3 top-1/2 -translate-y-1/2"
                    title={showPassword ? 'Hide password' : 'Show password'}
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>

                {/* Password Strength Checklist */}
                <div className="mt-1.5 grid grid-cols-2 gap-1 text-2xs text-muted-foreground">
                  <span className={`flex items-center gap-1 ${hasMinLength ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3 h-3" /> Min 8 chars
                  </span>
                  <span className={`flex items-center gap-1 ${hasUppercase ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3 h-3" /> 1 uppercase
                  </span>
                  <span className={`flex items-center gap-1 ${hasLowercase ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3 h-3" /> 1 lowercase
                  </span>
                  <span className={`flex items-center gap-1 ${hasNumber ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3 h-3" /> 1 number
                  </span>
                  <span className={`flex items-center gap-1 col-span-2 ${hasSpecialChar ? 'text-success font-bold' : ''}`}>
                    <CheckCircle2 className="w-3 h-3" /> 1 special character (@, #, $, %, etc.)
                  </span>
                </div>
              </div>

              <div>
                <Label htmlFor="auth-confirm-password" className="block text-xs font-semibold text-foreground mb-1">Confirm Password</Label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input id="auth-confirm-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    placeholder="Confirm secure password"
                    className="pl-9 pr-10"
                  />
                  <Button
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    variant="ghost" size="icon" className="absolute right-3 top-1/2 -translate-y-1/2"
                    title={showConfirmPassword ? 'Hide password' : 'Show password'}
                  >
                    {showConfirmPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              <div className="pt-1">
                <Button
                  type="submit"
                  disabled={loading || !isPasswordValid}
                  size="lg" className="w-full"
                >
                  <span>{loading ? 'Sending Verification OTP...' : 'Verify & Register'}</span>
                  <ArrowRight data-icon="inline-end" />
                </Button>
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
                  <Label htmlFor="auth-registered-mobile-number" className="block text-xs font-semibold text-foreground">Registered Mobile Number</Label>
                  <span className="text-2xs font-semibold text-muted-foreground">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-2.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-muted-foreground" />
                    <Badge variant="soft" >
                      BD +880
                    </Badge>
                  </div>
                  <Input id="auth-registered-mobile-number"
                    type="tel"
                    required
                    maxLength={10}
                    value={phoneDigits}
                    onChange={handleMobileNumberChange}
                    placeholder="1712345678"
                    className="pl-24 font-mono"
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

              <div className="text-center pt-1">
                <Button
                  type="button"
                  onClick={() => {
                    setMode('signin');
                    setErrorMessage(null);
                    setSuccessMessage(null);
                  }}
                  variant="link" size="sm"
                >
                  ← Back to Sign In
                </Button>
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
                  <Label htmlFor="auth-reset-token" className="block text-xs font-semibold text-foreground mb-1">Reset Token</Label>
                  <Input id="auth-reset-token"
                    type="text"
                    required
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste reset token here"
                    className="font-mono"
                  />
                </div>
              )}

              <div>
                <Label htmlFor="auth-new-password" className="block text-xs font-semibold text-foreground mb-1">New Password</Label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input id="auth-new-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    placeholder="Enter new strong password"
                    className="pl-9 pr-10"
                  />
                  <Button aria-label="Show or hide password"
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    variant="ghost" size="icon" className="absolute right-3 top-1/2 -translate-y-1/2"
                  >
                    {showPassword ? <EyeOff /> : <Eye />}
                  </Button>
                </div>
              </div>

              <div>
                <Label htmlFor="auth-confirm-new-password" className="block text-xs font-semibold text-foreground mb-1">Confirm New Password</Label>
                <div className="relative">
                  <Lock className="w-4 h-4 text-muted-foreground absolute left-3 top-1/2 -translate-y-1/2" />
                  <Input id="auth-confirm-new-password"
                    type={showConfirmPassword ? 'text' : 'password'}
                    required
                    value={confirmNewPassword}
                    onChange={(e) => setConfirmNewPassword(e.target.value)}
                    placeholder="Confirm new password"
                    className="pl-9 pr-10"
                  />
                  <Button aria-label="Show or hide password"
                    type="button"
                    onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                    variant="ghost" size="icon" className="absolute right-3 top-1/2 -translate-y-1/2"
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

          {/* 6. VERIFY EMAIL VIEW */}
          {mode === 'verify' && (
            <div className="space-y-4 text-center py-2">
              <div className="w-12 h-12 rounded-xl bg-primary/8 text-primary flex items-center justify-center mx-auto">
                <CheckCircle2 className="w-6 h-6 text-primary" />
              </div>

              <div>
                <h4 className="text-xs font-bold text-foreground">Email Verification</h4>
                <p className="text-2xs text-muted-foreground mt-0.5">
                  Confirm your email token to unlock B2B wholesale pricing and verified trade badges.
                </p>
              </div>

              <div className="bg-muted p-3 rounded-xl border border-border text-left space-y-2">
                <Label htmlFor="auth-verification-token" className="block text-2xs font-semibold text-foreground">Verification Token:</Label>
                <div className="flex gap-2">
                  <Input id="auth-verification-token"
                    type="text"
                    value={tokenInput}
                    onChange={(e) => setTokenInput(e.target.value)}
                    placeholder="Paste verification token"
                    className="flex-1 font-mono"
                  />
                  <Button
                    type="button"
                    onClick={() => handleAutoVerify(tokenInput)}
                    disabled={loading || !tokenInput.trim()}
                    size="sm"
                  >
                    {loading ? 'Verifying...' : 'Verify'}
                  </Button>
                </div>
              </div>

              <div className="pt-1 flex items-center justify-center gap-3 text-xs">
                <Button
                  type="button"
                  onClick={() => setMode('signin')}
                  variant="ghost" size="sm"
                >
                  Proceed to Sign In →
                </Button>
              </div>
            </div>
          )}
        </div>

        {/* Toggle Mode Footer */}
        <div className="mt-3 pt-3 border-t border-border text-center text-xs text-muted-foreground shrink-0">
          {mode === 'signin' && (
            <span>
              Don't have an account?{' '}
              <Button
                type="button"
                onClick={() => {
                  setMode('register');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                variant="link" size="sm"
              >
                Create one now
              </Button>
            </span>
          )}

          {mode === 'register' && (
            <span>
              Already have an account?{' '}
              <Button
                type="button"
                onClick={() => {
                  setMode('signin');
                  setErrorMessage(null);
                  setSuccessMessage(null);
                }}
                variant="link" size="sm"
              >
                Sign In
              </Button>
            </span>
          )}
        </div>

        {/* Security Badge Footer */}
        <div className="mt-2.5 py-1.5 px-3 bg-muted rounded-xl border border-border flex items-center justify-center gap-1.5 text-2xs text-muted-foreground shrink-0">
          <ShieldCheck className="w-3.5 h-3.5 text-primary" />
          <span>HTTP-Only Dual JWTs · SameSite=Strict · Anti-CSRF Protected</span>
        </div>
      </DialogContent>
    </Dialog>
  );
};

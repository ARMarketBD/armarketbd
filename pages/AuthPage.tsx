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
  Truck,
  Headset,
  UserPlus,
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
  const [isPasswordHintOpen, setIsPasswordHintOpen] = useState(false);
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


  if (mode === 'register') {
    const passwordRules = [
      { valid: hasMinLength, label: 'At least 8 characters' },
      { valid: hasUppercase, label: '1 uppercase letter (A-Z)' },
      { valid: hasLowercase, label: '1 lowercase letter (a-z)' },
      { valid: hasNumber, label: '1 number (0-9)' },
      { valid: hasSpecialChar, label: '1 special character (@, #, $, %, etc.)' },
    ];
    return (
      <main className="customer-register-shell relative min-h-screen overflow-hidden flex items-center justify-center px-3 py-5 sm:px-6 sm:py-8"
        style={{ background: 'linear-gradient(135deg,#d8f7f4 0%,#f5fffd 48%,#c7f2ed 100%)' }}>
        <div className="pointer-events-none absolute -top-36 left-[31%] h-72 w-72 rounded-full border-[34px] border-[#55cfc4]/45" />
        <div className="pointer-events-none absolute -right-28 top-0 h-96 w-96 rounded-full border-[42px] border-[#008f87]/20" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-96 w-96 rounded-full bg-[#009b91]" />
        <div className="pointer-events-none absolute -bottom-32 left-[18%] h-64 w-[42rem] -rotate-6 rounded-[50%] bg-[#79e0d4]/70" />
        <section className="relative z-10 grid w-full max-w-[1128px] grid-cols-1 overflow-hidden rounded-[30px] border border-white/80 bg-white shadow-[0_18px_60px_rgba(0,111,105,.18)] md:min-h-[1100px] md:grid-cols-[42%_58%]">
          <aside className="relative hidden flex-col justify-between overflow-hidden bg-[#fbffff] px-9 py-8 md:flex">
            <div className="relative z-10">
              <div className="mb-12 flex items-center gap-2.5">
                <div className="relative flex h-14 w-14 items-center justify-center text-[#008f85]">
                  <ShoppingBag className="h-12 w-12 stroke-[2.2]" />
                  <span className="absolute -top-1 text-[9px] font-black">AR</span>
                </div>
                <div className="leading-none">
                  <div className="whitespace-nowrap text-[30px] font-black tracking-tight text-[#071b3e]"><span className="italic text-[#079b8e]">AR</span> Market <span className="text-[#079b8e]">BD</span></div>
                  <div className="mt-2 whitespace-nowrap text-[14px] font-semibold italic text-[#153e43]">Shop Smart • Live Better</div>
                </div>
              </div>
              <h1 className="text-[37px] font-extrabold leading-[1.12] tracking-tight text-[#071b3e]">Welcome to<br/><span className="text-[#079b8e]">AR Market BD</span></h1>
              <p className="mt-5 max-w-[390px] text-[21px] leading-[1.35] text-[#101a37]">Create your account and enjoy a better shopping experience!</p>
            </div>
            <div className="relative my-4 flex h-[330px] items-center justify-center">
              <div className="absolute right-2 top-2 flex h-14 w-14 items-center justify-center rounded-2xl bg-[#079b8e] text-white shadow-lg"><span className="text-3xl">♥</span></div>
              <svg viewBox="0 0 440 330" role="img" aria-label="Shopping cart filled with shopping bags" className="h-full w-full drop-shadow-[0_15px_12px_rgba(0,90,85,.16)]">
                <defs><linearGradient id="registerCart" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#20c6b5"/><stop offset="1" stopColor="#008e86"/></linearGradient></defs>
                <path d="M112 120 L130 38 Q134 18 150 18 Q169 18 172 43 L179 120" fill="none" stroke="#164d63" strokeWidth="7" strokeLinecap="round"/>
                <path d="M202 119 L211 54 Q216 30 235 30 Q253 30 257 56 L266 119" fill="none" stroke="#164d63" strokeWidth="7" strokeLinecap="round"/>
                <path d="M275 135 L282 83 Q286 61 302 61 Q319 61 322 84 L329 135" fill="none" stroke="#164d63" strokeWidth="7" strokeLinecap="round"/>
                <path d="M75 93 L174 111 L160 231 L58 214 Z" fill="#08aa9d"/><path d="M164 113 L270 129 L260 250 L151 232 Z" fill="#f8ffff" stroke="#d5e9e7" strokeWidth="3"/>
                <path d="M267 139 L357 151 L348 251 L256 239 Z" fill="#09b6a8"/>
                <path d="M34 155 L388 172 L351 278 Q347 292 329 292 L88 278 Q72 276 67 260 Z" fill="url(#registerCart)" stroke="#008b83" strokeWidth="8" strokeLinejoin="round"/>
                <path d="M54 181 L369 195 M67 220 L356 232 M111 161 L104 270 M174 166 L168 276 M239 169 L235 283 M306 171 L301 286 M360 173 L344 286" stroke="#baf6ef" strokeWidth="7" opacity=".8"/>
                <path d="M87 284 L76 304 L320 318 L340 290" fill="none" stroke="#078d86" strokeWidth="13" strokeLinecap="round"/>
                <circle cx="103" cy="312" r="17" fill="#073b49"/><circle cx="103" cy="312" r="7" fill="#c7f7f2"/><circle cx="314" cy="318" r="17" fill="#073b49"/><circle cx="314" cy="318" r="7" fill="#c7f7f2"/>
                <path d="M381 103 l-7 -22 M402 112 l13 -19 M358 112 l-14 -15" stroke="#16b7a7" strokeWidth="8" strokeLinecap="round"/>
              </svg>
            </div>
            <div className="relative z-10 space-y-3.5 pb-1 text-[17px] text-[#0b1738]">
              <div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#d8f8f3] text-[#078f86]"><ShieldCheck className="h-7 w-7"/></span>Secure &amp; Safe Shopping</div>
              <div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#d8f8f3] text-[#078f86]"><Truck className="h-7 w-7"/></span>Fast Delivery</div>
              <div className="flex items-center gap-3"><span className="flex h-12 w-12 items-center justify-center rounded-full bg-[#d8f8f3] text-[#078f86]"><Headset className="h-7 w-7"/></span>24/7 Customer Support</div>
            </div>
          </aside>
          <div className="relative flex min-w-0 flex-col bg-white px-5 py-6 sm:px-8 sm:py-8 md:px-7 md:py-5">
            <header className="mb-5 flex items-center justify-center gap-5 border-b border-[#e5f7f4] bg-[#f0fffc] px-2 pb-5 pt-1 md:-mx-7 md:mt-[-20px] md:px-7 md:pt-5">
              <div className="flex h-[100px] w-[100px] shrink-0 items-center justify-center rounded-full bg-[#d8f8f3] text-[#078f86]"><User className="h-[65px] w-[65px] fill-current stroke-[1.3]"/></div>
              <div>
                <h2 className="text-[34px] font-extrabold leading-[1.05] tracking-tight text-[#07545a] sm:text-[39px]">Customer<br/>Registration</h2>
                <p className="mt-4 text-[20px] font-medium text-[#111a3a]">Join AR Market BD today!</p>
                <div className="mt-2 h-[6px] w-[108px] rounded-full bg-[#08a99c]"/>
              </div>
            </header>
            {errorMessage && <div className="mb-3 rounded-lg border border-rose-200 bg-rose-50 p-2.5 text-xs text-rose-700">{errorMessage}</div>}
            {successMessage && <div className="mb-3 rounded-lg border border-emerald-200 bg-emerald-50 p-2.5 text-xs text-emerald-700">{successMessage}</div>}
            <form onSubmit={handleRegisterSubmit} className="flex flex-1 flex-col gap-[18px]">
              <div className="relative">
                <User className="absolute left-7 top-1/2 h-8 w-8 -translate-y-1/2 text-[#596979]"/>
                <input type="text" required value={name} onChange={e=>setName(e.target.value)} placeholder="Full Name" className="h-[74px] w-full rounded-[16px] border-2 border-[#cbd1d8] bg-white pl-[100px] pr-5 text-[22px] text-[#293449] outline-none placeholder:text-[#596071] focus:border-[#0aa99d]"/>
              </div>
              <div className="relative">
                <Mail className="absolute left-7 top-1/2 h-8 w-8 -translate-y-1/2 fill-[#078f91] text-white"/>
                <input type="email" required value={email} onChange={e=>setEmail(e.target.value)} placeholder="Email Address" className="h-[74px] w-full rounded-[16px] border-2 border-[#cbd1d8] bg-white pl-[100px] pr-5 text-[22px] text-[#293449] outline-none placeholder:text-[#596071] focus:border-[#0aa99d]"/>
              </div>
              <div className="relative">
                <Phone className="absolute left-7 top-1/2 h-8 w-8 -translate-y-1/2 fill-[#078f91] text-[#078f91]"/>
                <input type="tel" required maxLength={10} value={phoneDigits} onChange={handleMobileNumberChange} placeholder="Mobile Number" className="h-[74px] w-full rounded-[16px] border-2 border-[#cbd1d8] bg-white pl-[100px] pr-5 text-[22px] text-[#293449] outline-none placeholder:text-[#596071] focus:border-[#0aa99d]"/>
              </div>
              <div className="relative">
                <Lock className="absolute left-7 top-1/2 h-8 w-8 -translate-y-1/2 text-[#078f91]"/>
                <input type={showPassword?'text':'password'} required value={password} onFocus={()=>setIsPasswordHintOpen(!isPasswordValid)} onBlur={()=>setIsPasswordHintOpen(false)} onChange={e=>{setPassword(e.target.value);setIsPasswordHintOpen(!(e.target.value.length>=8&&/[A-Z]/.test(e.target.value)&&/[a-z]/.test(e.target.value)&&/[0-9]/.test(e.target.value)&&/[^\w\s]|_/.test(e.target.value)));}} placeholder="Set Password" className="h-[74px] w-full rounded-[16px] border-2 border-[#0aa99d] bg-white pl-[100px] pr-[76px] text-[22px] text-[#293449] outline-none placeholder:text-[#596071]"/>
                <button type="button" onClick={()=>setShowPassword(v=>!v)} className="absolute right-6 top-1/2 -translate-y-1/2 text-[#596071]">{showPassword?<Eye className="h-8 w-8"/>:<EyeOff className="h-8 w-8"/>}</button>
                {isPasswordHintOpen && !isPasswordValid && <div id="registration-password-requirements" className="absolute left-[76px] top-[78px] z-30 w-[min(340px,calc(100vw-120px))] rounded-[15px] border-2 border-[#66c9bf] bg-white p-4 shadow-[0_8px_24px_rgba(0,128,128,.18)]"><p className="mb-2 font-bold text-[#08766e]">Password must include:</p><div className="space-y-1 text-[14px]">{passwordRules.map(rule=><div key={rule.label} className="flex items-center gap-2 text-[#17213b]"><span className={`flex h-5 w-5 items-center justify-center rounded-full text-[12px] font-bold text-white ${rule.valid?'bg-[#14b981]':'bg-[#e45b68]'}`}>{rule.valid?'✓':'✕'}</span>{rule.label}</div>)}</div></div>}
              </div>
              <div className="relative">
                <Lock className="absolute left-7 top-1/2 h-8 w-8 -translate-y-1/2 text-[#078f91]"/>
                <input type={showConfirmPassword?'text':'password'} required value={confirmPassword} onChange={e=>setConfirmPassword(e.target.value)} placeholder="Confirm Password" className="h-[74px] w-full rounded-[16px] border-2 border-[#cbd1d8] bg-white pl-[100px] pr-[76px] text-[22px] text-[#293449] outline-none placeholder:text-[#596071] focus:border-[#0aa99d]"/>
                <button type="button" onClick={()=>setShowConfirmPassword(v=>!v)} className="absolute right-6 top-1/2 -translate-y-1/2 text-[#596071]">{showConfirmPassword?<Eye className="h-8 w-8"/>:<EyeOff className="h-8 w-8"/>}</button>
              </div>
              <button type="submit" disabled={loading || !isPasswordValid} className="mt-1 flex h-[84px] w-full items-center justify-center gap-5 rounded-[18px] bg-gradient-to-r from-[#009b91] to-[#079d91] text-[25px] font-extrabold text-white shadow-sm transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60"><UserPlus className="h-10 w-10 fill-white"/> {loading?'Verifying...':'Verify & Register'} <ArrowRight className="h-8 w-8"/></button>
            </form>
            <div className="mt-5 border-t-2 border-[#d6dbe0] pt-5 text-center text-[19px] text-[#111a3a]">Already have an account? <button type="button" onClick={()=>{setMode('login');setErrorMessage(null);setSuccessMessage(null);}} className="font-extrabold text-[#078f86] hover:underline">Sign In <ArrowRight className="inline h-6 w-6"/></button></div>
          </div>
        </section>
        <style>{`@media(max-width:767px){.customer-register-shell{min-height:calc(100vh - 64px)!important;padding:12px!important}.customer-register-shell section{max-width:560px!important;min-height:0!important;border-radius:22px!important}.customer-register-shell section>div{padding:20px 16px!important}.customer-register-shell header{gap:12px!important}.customer-register-shell header>div:first-child{height:68px!important;width:68px!important}.customer-register-shell header h2{font-size:26px!important}.customer-register-shell header p{font-size:15px!important;margin-top:8px!important}.customer-register-shell form{gap:13px!important}.customer-register-shell form input{height:60px!important;font-size:17px!important;padding-left:70px!important}.customer-register-shell form svg{left:20px!important;height:24px!important;width:24px!important}.customer-register-shell form button svg{left:auto!important}.customer-register-shell form>button{height:66px!important;font-size:19px!important}.customer-register-shell>div{display:none!important}}`}</style>
      </main>
    );
  }

  if (mode === 'login' || mode === '2fa') {
    return (
      <main className="min-h-[100svh] w-full overflow-hidden bg-[#eaf8fb] px-3 py-4 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <section className="mx-auto grid min-h-[calc(100svh-3rem)] w-full max-w-[1500px] grid-cols-1 overflow-hidden rounded-[28px] bg-white shadow-[0_24px_80px_rgba(0,72,86,.16)] lg:grid-cols-[minmax(460px,40%)_minmax(0,60%)]">
          <div className="relative z-10 flex min-w-0 flex-col justify-center bg-white px-6 py-9 sm:px-10 lg:px-11 xl:px-14">
            <div className="mx-auto w-full max-w-[490px]">
              <button type="button" onClick={onNavigateHome} className="mb-8 inline-flex items-center gap-3 text-left">
                <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#008080] text-3xl font-black tracking-tight text-white shadow-lg">AR</span>
                <span>
                  <span className="block text-[25px] font-extrabold tracking-tight text-[#102b3b]">AR Market BD</span>
                  <span className="mt-1 block text-sm font-medium text-slate-500">Buy · Sell · Grow Together</span>
                </span>
              </button>

              <div className="mb-7 text-center">
                <h1 className="text-3xl font-extrabold tracking-tight text-[#102b3b] sm:text-[38px]">Welcome Back!</h1>
                <p className="mt-2 text-base text-slate-600">Sign in to your account to continue</p>
                <div className="mx-auto mt-5 h-[3px] w-28 rounded-full bg-gradient-to-r from-transparent via-[#08a99c] to-transparent" />
              </div>

              <div className="mb-7 flex justify-center">
                <div className="inline-flex min-w-[220px] items-center justify-center gap-3 rounded-2xl bg-[#008f89] px-8 py-4 text-lg font-bold text-white shadow-md">
                  <User className="h-6 w-6 fill-current" />
                  Login
                </div>
              </div>

              {errorMessage && (
                <div className="mb-4 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-700" role="alert">{errorMessage}</div>
              )}
              {successMessage && (
                <div className="mb-4 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-700" role="status">{successMessage}</div>
              )}

              {mode === 'login' ? (
                <form onSubmit={handleLoginSubmit} className="space-y-5">
                  <div className="relative">
                    <Mail className="absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#40566a]" />
                    <input
                      type="text"
                      required
                      autoComplete="username"
                      value={email}
                      onChange={(e) => setEmail(e.target.value)}
                      placeholder="Email Address or Phone Number"
                      aria-label="Email Address or Phone Number"
                      className="h-[62px] w-full rounded-2xl border border-[#d5e0e8] bg-white pl-14 pr-4 text-base text-[#24364a] outline-none transition focus:border-[#08a99c] focus:ring-4 focus:ring-[#08a99c]/10"
                    />
                  </div>
                  <div>
                    <div className="relative">
                      <Lock className="absolute left-5 top-1/2 h-5 w-5 -translate-y-1/2 text-[#40566a]" />
                      <input
                        type={showPassword ? 'text' : 'password'}
                        required
                        autoComplete="current-password"
                        value={password}
                        onChange={(e) => setPassword(e.target.value)}
                        placeholder="Password"
                        aria-label="Password"
                        className="h-[62px] w-full rounded-2xl border border-[#d5e0e8] bg-white pl-14 pr-14 text-base text-[#24364a] outline-none transition focus:border-[#08a99c] focus:ring-4 focus:ring-[#08a99c]/10"
                      />
                      <button type="button" onClick={() => setShowPassword(v => !v)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-5 top-1/2 -translate-y-1/2 text-slate-500 hover:text-[#008080]">
                        {showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}
                      </button>
                    </div>
                    <div className="mt-3 text-right">
                      <button type="button" onClick={() => { setMode('forgot'); setErrorMessage(null); setSuccessMessage(null); }} className="text-sm font-semibold text-[#008f89] underline-offset-4 hover:underline">Forgot password?</button>
                    </div>
                  </div>
                  <button type="submit" disabled={loading} className="flex h-[66px] w-full items-center justify-center gap-3 rounded-2xl bg-gradient-to-r from-[#008f89] to-[#00a69b] text-lg font-extrabold text-white shadow-[0_10px_24px_rgba(0,143,137,.2)] transition hover:brightness-95 disabled:cursor-not-allowed disabled:opacity-60">
                    {loading ? 'Signing In...' : 'Login'} <ArrowRight className="h-6 w-6" />
                  </button>
                </form>
              ) : (
                <form onSubmit={handle2FASubmit} className="space-y-5">
                  <div className="rounded-2xl border border-[#c8eeea] bg-[#effcf9] p-4 text-sm text-[#07545a]">
                    <p className="font-bold">Two-Factor Authentication</p>
                    <p className="mt-1 text-xs">Enter the active 6-digit code from your authenticator app.</p>
                  </div>
                  <input type="text" inputMode="numeric" maxLength={6} required autoFocus value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" className="h-[62px] w-full rounded-2xl border border-[#d5e0e8] text-center font-mono text-2xl tracking-[.5em] outline-none focus:border-[#08a99c]" />
                  <button type="submit" disabled={loading || totpCode.length !== 6} className="flex h-[66px] w-full items-center justify-center gap-3 rounded-2xl bg-[#008f89] text-lg font-extrabold text-white disabled:opacity-60">{loading ? 'Verifying...' : 'Verify & Continue'} <ArrowRight className="h-6 w-6" /></button>
                  <button type="button" onClick={() => { setMode('login'); setTotpCode(''); }} className="w-full text-sm font-semibold text-slate-500 hover:text-[#008080]">← Back to Login</button>
                </form>
              )}

              <div className="mt-7 flex items-center gap-4 text-sm text-slate-500">
                <span className="h-px flex-1 bg-slate-200" />or<span className="h-px flex-1 bg-slate-200" />
              </div>
              <div className="mt-5 flex items-center justify-center gap-3 rounded-2xl border border-[#bcebe7] bg-[#effcfb] px-4 py-4 text-sm font-medium text-[#173c46]">
                <ShieldCheck className="h-6 w-6 shrink-0 text-[#008f89]" />
                Your data is safe and secure with us
              </div>
              <div className="mt-8 text-center text-sm text-[#24364a]">
                Don't have an account?{' '}
                <button type="button" onClick={() => onNavigatePage ? onNavigatePage('register', '/register') : setMode('register')} className="font-extrabold text-[#008f89] hover:underline">Create one now <ArrowRight className="inline h-4 w-4" /></button>
              </div>
            </div>
          </div>

          <aside className="relative hidden min-h-full overflow-hidden bg-[#dff7fb] lg:flex lg:flex-col lg:justify-between">
            <div className="absolute inset-0 bg-[radial-gradient(circle_at_80%_15%,rgba(255,255,255,.95),transparent_38%),linear-gradient(135deg,#dffaff_0%,#bcecf4_48%,#e8fbff_100%)]" />
            <div className="absolute -right-28 -top-32 h-[460px] w-[460px] rounded-full border-[60px] border-[#008080]/10" />
            <div className="relative z-10 px-10 pt-14 xl:px-16 xl:pt-20">
              <p className="mb-3 font-serif text-[30px] italic text-[#087d7c]">Bangladesh's Trusted</p>
              <h2 className="max-w-[700px] text-[clamp(42px,4.4vw,76px)] font-black leading-[.98] tracking-tight text-[#073e4b]">B2B &amp; B2C<br/>Marketplace</h2>
              <p className="mt-5 text-2xl font-bold text-[#263d55]">Import <span className="text-[#00a69b]">·</span> Wholesale <span className="text-[#00a69b]">·</span> Retail</p>
              <p className="mt-8 max-w-sm border-l-[5px] border-[#00a69b] pl-5 text-lg leading-relaxed text-[#263d55]">Shop smarter, sell bigger, and grow together with AR Market BD.</p>
            </div>
            <div className="relative z-10 flex flex-1 items-end justify-center px-5 pb-2">
              <img src="/assets/images/hero_mobile_shopping_model_1790628376818.jpg" alt="AR Market BD online shopping experience" className="max-h-[54vh] w-full max-w-[760px] object-contain object-bottom drop-shadow-[0_24px_28px_rgba(0,80,90,.18)]" />
            </div>
            <div className="relative z-10 mx-8 mb-8 grid grid-cols-3 divide-x divide-[#8fcbd0] rounded-3xl border border-white/80 bg-white/85 px-4 py-5 shadow-lg backdrop-blur">
              <div className="flex items-center justify-center gap-2 text-sm font-semibold text-[#163b49]"><ShieldCheck className="h-7 w-7 text-[#008f89]" /><span>Secure<br/>Transactions</span></div>
              <div className="flex items-center justify-center gap-2 text-sm font-semibold text-[#163b49]"><Headset className="h-7 w-7 text-[#008f89]" /><span>24/7<br/>Support</span></div>
              <div className="flex items-center justify-center gap-2 text-sm font-semibold text-[#163b49]"><Truck className="h-7 w-7 text-[#008f89]" /><span>Fast<br/>Delivery</span></div>
            </div>
          </aside>
          <div className="relative z-10 flex items-center justify-center gap-5 bg-[#e8fbfb] px-5 py-5 lg:hidden">
            <span className="text-sm font-semibold text-[#087d7c]">Secure Transactions</span>
            <span className="text-sm font-semibold text-[#087d7c]">24/7 Support</span>
            <span className="text-sm font-semibold text-[#087d7c]">Fast Delivery</span>
          </div>
        </section>
      </main>
    );
  }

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

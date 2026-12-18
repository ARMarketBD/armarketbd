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
import { useSiteBranding } from '../hooks/useSiteBranding';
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
  const siteBranding = useSiteBranding();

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

  const isMode = (expected: typeof mode): boolean => mode === expected;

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


  if (isMode('register')) {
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
            <div className="relative my-4 flex h-[420px] items-end justify-end overflow-hidden">
              {siteBranding.customerRegisterMemorialImageUrl && (
                <img src={siteBranding.customerRegisterMemorialImageUrl} alt="National Martyrs’ Memorial" className="absolute inset-x-0 bottom-0 z-0 h-[68%] w-full object-contain object-bottom opacity-90" />
              )}
              {siteBranding.customerRegisterWomanImageUrl ? (
                <img src={siteBranding.customerRegisterWomanImageUrl} alt="AR Market BD customer shopping promotion" className="relative z-10 ml-auto h-full max-w-full object-contain object-bottom drop-shadow-[0_15px_12px_rgba(0,90,85,.16)]" />
              ) : (
                <svg viewBox="0 0 440 330" role="img" aria-label="Shopping cart filled with shopping bags" className="relative z-10 h-full w-full drop-shadow-[0_15px_12px_rgba(0,90,85,.16)]">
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
              )}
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

  // Dedicated reference-matched login experience. Registration and recovery flows below remain unchanged.
  if (isMode('login') || isMode('2fa')) {
    return (
      <main className="arm-login-shell relative min-h-screen w-full overflow-hidden bg-[#eafcff]">
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(circle_at_78%_18%,rgba(39,220,221,.38),transparent_34%),linear-gradient(118deg,#f8feff_0%,#d9faff_48%,#a6edf2_100%)]" />
        <div className="pointer-events-none absolute -left-24 -top-28 h-[430px] w-[430px] rounded-full border-[58px] border-[#b8f4f1]/55" />
        <div className="pointer-events-none absolute -bottom-40 -left-24 h-[360px] w-[700px] -rotate-6 rounded-[50%] bg-[#009d97]" />
        <div className="pointer-events-none absolute -bottom-52 right-[-8%] h-[420px] w-[850px] rotate-[-8deg] rounded-[50%] bg-[#00aaa5]/80" />

        <div className="relative z-10 mx-auto grid min-h-screen w-full max-w-[1800px] grid-cols-1 items-center gap-0 px-4 py-5 sm:px-7 lg:grid-cols-[minmax(500px,40%)_minmax(0,60%)] lg:px-10 lg:py-8">
          <section className="relative z-20 mx-auto flex w-full max-w-[560px] flex-col rounded-[34px] border border-white/90 bg-white px-7 py-8 shadow-[0_24px_70px_rgba(0,93,105,.18)] sm:px-10 sm:py-10 lg:min-h-[880px] lg:justify-center lg:px-11 lg:py-12">
            <div className="mb-10 flex items-center justify-center gap-4 sm:mb-12">
              <div className="flex h-[76px] w-[76px] items-center justify-center text-[46px] font-black italic leading-none tracking-[-7px] text-[#008f88]">AR</div>
              <div className="min-w-0">
                <div className="whitespace-nowrap text-[27px] font-extrabold tracking-[-1.2px] text-[#008f88] sm:text-[31px]">AR Market <span className="text-[#102d3c]">BD</span></div>
                <div className="mt-1 text-[14px] font-medium tracking-wide text-[#172b3a] sm:text-[16px]">Buy · Sell · Grow Together</div>
              </div>
            </div>

            <div className="mb-8 text-center">
              <h1 className="text-[34px] font-extrabold leading-tight tracking-[-1.4px] text-[#102b3a] sm:text-[42px]">Welcome Back!</h1>
              <p className="mt-2 text-[17px] font-medium text-[#172b3a] sm:text-[20px]">Sign in to your account to continue</p>
            </div>

            {errorMessage && (
              <div className="mb-5 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" /> <span>{errorMessage}</span>
              </div>
            )}
            {successMessage && (
              <div className="mb-5 flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" /> <span>{successMessage}</span>
              </div>
            )}

            {isMode('login') ? (
              <form onSubmit={handleLoginSubmit} className="space-y-5">
                <div className="relative">
                  <Mail className="absolute left-5 top-1/2 h-7 w-7 -translate-y-1/2 text-[#294252]" />
                  <input
                    type="text"
                    inputMode="email"
                    autoComplete="username"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="Email Address or Phone Number"
                    aria-label="Email Address or Phone Number"
                    className="h-[68px] w-full rounded-[19px] border-2 border-[#dce3e7] bg-white pl-[76px] pr-5 text-[17px] text-[#253a49] outline-none transition focus:border-[#009b93] sm:text-[19px]"
                  />
                </div>
                <div>
                  <div className="relative">
                    <Lock className="absolute left-5 top-1/2 h-7 w-7 -translate-y-1/2 text-[#294252]" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="Password"
                      aria-label="Password"
                      className="h-[68px] w-full rounded-[19px] border-2 border-[#dce3e7] bg-white pl-[76px] pr-[76px] text-[17px] text-[#253a49] outline-none transition focus:border-[#009b93] sm:text-[19px]"
                    />
                    <button type="button" onClick={() => setShowPassword(!showPassword)} aria-label={showPassword ? 'Hide password' : 'Show password'} className="absolute right-5 top-1/2 -translate-y-1/2 text-[#294252]">
                      {showPassword ? <EyeOff className="h-7 w-7" /> : <Eye className="h-7 w-7" />}
                    </button>
                  </div>
                  <div className="mt-3 text-right">
                    <button type="button" onClick={() => { setMode('forgot'); setErrorMessage(null); setSuccessMessage(null); }} className="text-[16px] font-semibold text-[#008f88] underline underline-offset-2 hover:text-[#006e68]">Forgot password?</button>
                  </div>
                </div>
                <button type="submit" disabled={loading} className="flex h-[72px] w-full items-center justify-center gap-4 rounded-[19px] bg-[#079b93] text-[23px] font-extrabold text-white shadow-[0_8px_18px_rgba(0,137,130,.16)] transition hover:bg-[#00877f] disabled:cursor-not-allowed disabled:opacity-60">
                  {loading ? 'Signing in...' : 'Login'} <ArrowRight className="h-8 w-8" />
                </button>
              </form>
            ) : (
              <form onSubmit={handle2FASubmit} className="space-y-5">
                <div className="rounded-2xl border border-[#bfece7] bg-[#eafaf8] p-4 text-sm text-[#15545a]">
                  <div className="mb-1 flex items-center gap-2 font-bold"><KeyRound className="h-5 w-5" /> Two-Factor Authentication</div>
                  Enter the active 6-digit code from your authenticator app.
                </div>
                <input type="text" maxLength={6} required autoFocus value={totpCode} onChange={(e) => setTotpCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" aria-label="6-digit authenticator code" className="h-[68px] w-full rounded-[19px] border-2 border-[#dce3e7] text-center font-mono text-2xl tracking-[.5em] text-[#253a49] outline-none focus:border-[#009b93]" />
                <button type="submit" disabled={loading || totpCode.length !== 6} className="flex h-[72px] w-full items-center justify-center gap-3 rounded-[19px] bg-[#079b93] text-[21px] font-extrabold text-white disabled:opacity-60">{loading ? 'Verifying...' : 'Verify & Continue'} <ArrowRight className="h-7 w-7" /></button>
                <button type="button" onClick={() => { setMode('login'); setTotpCode(''); }} className="w-full text-center text-sm font-semibold text-[#008f88]">← Return to Login</button>
              </form>
            )}

            {isMode('login') && (
              <>
                <div className="my-7 flex items-center gap-4 text-[17px] font-semibold text-[#102b3a]"><span className="h-px flex-1 bg-[#d9e3e5]" />or<span className="h-px flex-1 bg-[#d9e3e5]" /></div>
                <div className="flex h-[62px] items-center justify-center gap-3 rounded-[18px] border border-[#c7eee9] bg-[#e4f8f5] text-[16px] font-semibold text-[#102b3a]">
                  <ShieldCheck className="h-8 w-8 fill-[#079b93] text-white" /> Your data is safe and secure with us
                </div>
                <div className="mt-8 text-center text-[16px] text-[#102b3a] sm:text-[18px]">
                  Don't have an account?{' '}
                  <button type="button" onClick={() => { setMode('register'); setErrorMessage(null); setSuccessMessage(null); }} className="font-extrabold text-[#008f88] hover:underline">Create one now <ArrowRight className="inline h-5 w-5" /></button>
                </div>
              </>
            )}
          </section>

          <aside className="relative hidden min-h-[780px] flex-col justify-between overflow-hidden pl-8 pr-3 py-8 lg:flex xl:pl-16">
            <div className="absolute inset-0 bg-[linear-gradient(115deg,rgba(194,250,250,.20),rgba(92,225,230,.32)_55%,rgba(206,251,255,.62))]" />
            <div className="absolute -right-24 top-[-100px] h-[460px] w-[460px] rounded-full bg-[#3be0e4]/25 blur-2xl" />
            <div className="absolute right-[-8%] top-0 h-[600px] w-[650px] rounded-full border-[70px] border-white/20" />
            <div className="relative z-10 mt-6 max-w-[720px]">
              <p className="mb-5 font-serif text-[34px] italic text-[#00877f] underline decoration-[#00877f] decoration-2 underline-offset-8 xl:text-[42px]">Bangladesh's Trusted</p>
              <h2 className="text-[58px] font-black leading-[.99] tracking-[-2.5px] text-[#073747] xl:text-[76px]">B2B &amp; B2C<br/>Marketplace</h2>
              <p className="mt-5 text-[27px] font-bold text-[#102f40] xl:text-[32px]">Import <span className="text-[#009c94]">·</span> Wholesale <span className="text-[#009c94]">·</span> Retail</p>
              <div className="mt-9 max-w-[390px] border-l-[7px] border-[#079b93] pl-6 text-[22px] leading-[1.45] text-[#102b3a]">
                Shop smarter, sell bigger,<br/>and grow together with<br/>AR Market BD.
              </div>
            </div>

            <div className="relative z-10 flex min-h-[390px] flex-1 items-end justify-center">
              <svg viewBox="0 0 900 480" role="img" aria-label="AR Market BD shopping cart and mobile marketplace illustration" className="h-full max-h-[500px] w-full overflow-visible">
                <defs>
                  <linearGradient id="armCart" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stopColor="#18c8bd"/><stop offset="1" stopColor="#008c87"/></linearGradient>
                  <linearGradient id="armPhone" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="#faffff"/><stop offset="1" stopColor="#d8f8f7"/></linearGradient>
                </defs>
                <path d="M0 395 Q180 350 330 392 T900 380 L900 480 L0 480Z" fill="#a9eef0" opacity=".72"/>
                <path d="M0 420 Q170 385 300 418 T900 405" fill="none" stroke="#65cfd2" strokeWidth="5"/>
                <g opacity=".78" fill="#38b8d4">
                  <path d="M45 390V300h36v90zm45 0V270h30v120zm40 0V325h43v65zm60 0V282h35v108zm48 0V250h28v140zm42 0V300h42v90z"/>
                  <path d="M285 390V320h25v70zm38 0V275h36v115zm47 0V305h30v85z"/>
                </g>
                <g transform="translate(120 80)">
                  <path d="M80 190L20 60Q12 40 32 33Q50 26 60 48L128 184" fill="none" stroke="#24495a" strokeWidth="12" strokeLinecap="round"/>
                  <path d="M145 184L166 75Q171 51 192 53Q214 55 215 80L208 192" fill="none" stroke="#24495a" strokeWidth="12" strokeLinecap="round"/>
                  <path d="M70 160L285 172L260 315L95 300Z" fill="#f8ffff" stroke="#c8e5e4" strokeWidth="5"/>
                  <path d="M95 300L260 315L245 360L112 347Z" fill="url(#armCart)"/>
                  <path d="M102 210L265 220M100 255L257 266" stroke="#b5efea" strokeWidth="7"/>
                  <path d="M70 170L300 184L270 340L98 322Z" fill="none" stroke="#078f89" strokeWidth="13" strokeLinejoin="round"/>
                  <path d="M95 320L82 377M270 338L291 382" stroke="#24495a" strokeWidth="12" strokeLinecap="round"/>
                  <circle cx="83" cy="389" r="22" fill="#173c4b"/><circle cx="83" cy="389" r="9" fill="#d7fbf7"/>
                  <circle cx="294" cy="393" r="22" fill="#173c4b"/><circle cx="294" cy="393" r="9" fill="#d7fbf7"/>
                  <path d="M118 167L110 98Q108 79 126 76Q145 73 151 95L164 171" fill="none" stroke="#24495a" strokeWidth="9"/>
                  <path d="M126 165L165 170L177 270L113 263Z" fill="#079d96"/>
                  <path d="M176 170L230 174L237 278L173 271Z" fill="#fff" stroke="#cce8e5" strokeWidth="3"/>
                  <text x="144" y="230" fontSize="28" fontWeight="900" fill="#fff">AR</text>
                </g>
                <g transform="translate(550 12) rotate(7 140 210)">
                  <rect x="20" y="0" width="260" height="440" rx="43" fill="#152b37"/>
                  <rect x="31" y="12" width="238" height="416" rx="34" fill="url(#armPhone)"/>
                  <rect x="100" y="17" width="95" height="12" rx="6" fill="#172f3a"/>
                  <text x="52" y="62" fontSize="22" fontWeight="800" fill="#078e87">AR Market BD</text>
                  <rect x="48" y="80" width="204" height="39" rx="18" fill="#fff" stroke="#d2e8e6"/>
                  <text x="64" y="105" fontSize="13" fill="#657984">Search products...</text>
                  <rect x="48" y="132" width="204" height="104" rx="16" fill="#08a99e"/>
                  <text x="65" y="171" fontSize="19" fontWeight="700" fill="#fff">Smart Shopping</text>
                  <text x="65" y="197" fontSize="19" fontWeight="700" fill="#fff">Better Living</text>
                  <rect x="65" y="207" width="76" height="20" rx="10" fill="#fff"/>
                  <text x="75" y="221" fontSize="11" fontWeight="700" fill="#078e87">Shop Now</text>
                  <g>
                    <circle cx="80" cy="276" r="24" fill="#d5f5f1"/><circle cx="150" cy="276" r="24" fill="#fff0d7"/><circle cx="220" cy="276" r="24" fill="#dceeff"/>
                    <text x="67" y="281" fontSize="17" fill="#078e87">R</text><text x="137" y="281" fontSize="17" fill="#d68b22">W</text><text x="207" y="281" fontSize="17" fill="#278acb">I</text>
                    <text x="56" y="317" fontSize="12" fontWeight="700" fill="#223e4a">Retail</text><text x="125" y="317" fontSize="12" fontWeight="700" fill="#223e4a">Wholesale</text><text x="205" y="317" fontSize="12" fontWeight="700" fill="#223e4a">Import</text>
                    <rect x="48" y="335" width="58" height="56" rx="10" fill="#fff"/><rect x="120" y="335" width="58" height="56" rx="10" fill="#fff"/><rect x="192" y="335" width="58" height="56" rx="10" fill="#fff"/>
                  </g>
                </g>
              </svg>
            </div>

            <div className="relative z-10 mb-2 flex items-center justify-between gap-3 rounded-[28px] border border-white/80 bg-white/90 px-5 py-5 shadow-[0_12px_35px_rgba(0,100,110,.12)] xl:px-8">
              <div className="flex items-center gap-3 text-[#102b3a]"><ShieldCheck className="h-11 w-11 shrink-0 fill-[#079b93] text-white"/><span className="text-[16px] font-semibold leading-tight xl:text-[18px]">Secure<br/>Transactions</span></div>
              <span className="h-12 w-px bg-[#a8c5c9]"/>
              <div className="flex items-center gap-3 text-[#102b3a]"><Headset className="h-11 w-11 shrink-0 text-[#079b93]"/><span className="text-[16px] font-semibold leading-tight xl:text-[18px]">24/7<br/>Support</span></div>
              <span className="h-12 w-px bg-[#a8c5c9]"/>
              <div className="flex items-center gap-3 text-[#102b3a]"><Truck className="h-11 w-11 shrink-0 text-[#079b93]"/><span className="text-[16px] font-semibold leading-tight xl:text-[18px]">Fast<br/>Delivery</span></div>
            </div>
          </aside>
        </div>
        <style>{`@media(max-width:1023px){.arm-login-shell{min-height:100vh}.arm-login-shell>div:last-of-type{display:block}.arm-login-shell section{min-height:0!important;margin:12px auto;padding:30px 24px!important}.arm-login-shell section>div:first-child{margin-bottom:34px!important}}@media(max-width:480px){.arm-login-shell section{border-radius:24px!important;padding:26px 19px!important}.arm-login-shell section h1{font-size:32px!important}.arm-login-shell section input{height:60px!important;font-size:15px!important;padding-left:62px!important}.arm-login-shell section form>button{height:62px!important;font-size:19px!important}.arm-login-shell section>div:nth-last-child(2){font-size:14px!important}}`}</style>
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
                  isMode('login') || isMode('2fa')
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
                  isMode('register') || isMode('register_otp')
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
                  isMode('verify')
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
          {isMode('login') && (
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
          {isMode('2fa') && (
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
          {isMode('register') && (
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
          {isMode('register_otp') && (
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
          {isMode('verify') && (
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
          {isMode('forgot') && (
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
          {isMode('forgot_otp') && (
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
          {isMode('reset') && (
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

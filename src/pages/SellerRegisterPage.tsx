import React, { useState } from 'react';
import {
  Lock,
  ArrowLeft,
  ShieldCheck,
  CheckCircle2,
  ArrowRight,
  ShoppingBag,
  Building2,
  Globe,
  Sparkles,
  AlertCircle,
  Eye,
  EyeOff,
  User,
  Phone,
  Mail,
  Store,
  Check,
  X
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { OtpInputBoxes } from '../components/OtpInputBoxes';

export type SellerCategoryType = 'retailer' | 'wholesaler' | 'importer';

interface SellerRegisterPageProps {
  category: SellerCategoryType;
  onNavigatePage: (pageId: string, urlPath?: string) => void;
  onShowToast?: (msg: string) => void;
}

export const SellerRegisterPage: React.FC<SellerRegisterPageProps> = ({
  category,
  onNavigatePage,
  onShowToast,
}) => {
  const { user, isAuthenticated, register, verifyRegistrationOtp, resendOtp } = useAuth();

  // Redirect authenticated users away from seller registration form
  React.useEffect(() => {
    if (isAuthenticated && user) {
      if (user.role === 'seller') {
        const catKey = (user.business_type || 'retailer').toLowerCase();
        onNavigatePage(`seller-${catKey}-dashboard`, `/seller/${catKey}/dashboard`);
      } else if (user.role === 'admin') {
        onNavigatePage('admin', '/admin');
      } else {
        onNavigatePage('customer-dashboard', '/customer-dashboard');
      }
    }
  }, [isAuthenticated, user, onNavigatePage]);

  // Category Configuration
  const categoryDetails = {
    retailer: {
      key: 'Retailer',
      title: 'Retailer Merchant Account',
      badge: 'B2C Direct Sales',
      icon: ShoppingBag,
      description: 'Single-item retail store selling directly to Bangladeshi consumers.',
      urlPath: '/register/retailer',
    },
    wholesaler: {
      key: 'Wholesaler',
      title: 'Wholesaler Merchant Account',
      badge: 'B2B Wholesale & Factory',
      icon: Building2,
      description: 'Bulk quantities, MOQ controls, and tiered volume pricing for businesses.',
      urlPath: '/register/wholesaler',
    },
    importer: {
      key: 'Importer',
      title: 'Importer Merchant Account',
      badge: 'Cross-Border & Imports',
      icon: Globe,
      description: 'Foreign trade, customs-cleared goods, and international supplier distribution.',
      urlPath: '/register/importer',
    },
  };

  const currentCategory = categoryDetails[category] || categoryDetails.wholesaler;
  const CategoryIcon = currentCategory.icon;

  // Form State
  const [storeName, setStoreName] = useState('');
  const [ownerName, setOwnerName] = useState('');
  const [email, setEmail] = useState('');
  const [phoneDigits, setPhoneDigits] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirmPassword, setShowConfirmPassword] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState('');
  const [otpStep, setOtpStep] = useState(false);
  const [otpPhone, setOtpPhone] = useState('');
  const [otpPhoneMasked, setOtpPhoneMasked] = useState('');
  const [otpExpiresIn, setOtpExpiresIn] = useState(15);
  const [otpCooldown, setOtpCooldown] = useState(60);
  const [otpResending, setOtpResending] = useState(false);
  const [otpSuccessMessage, setOtpSuccessMessage] = useState<string | null>(null);

  // Password Strength Live Requirements Validation
  const hasMinLength = password.length >= 8;
  const hasUppercase = /[A-Z]/.test(password);
  const hasLowercase = /[a-z]/.test(password);
  const hasNumber = /[0-9]/.test(password);
  const hasSpecialChar = /[!@#$%^&*()_+\-=\[\]{};':"\\|,.<>\/?`~]/.test(password);
  const isPasswordValid = hasMinLength && hasUppercase && hasLowercase && hasNumber && hasSpecialChar;

  // Mobile number formatter: purely 10 digits in input box
  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    let raw = e.target.value;
    // Strip out non-digits
    let digits = raw.replace(/\D/g, '');
    // If user pasted something starting with 880 or +880, strip the 880 prefix
    if (digits.startsWith('880') && digits.length > 3) {
      digits = digits.slice(3);
    }
    if (digits.length > 10) {
      digits = digits.slice(0, 10);
    }
    setPhoneDigits(digits);
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!storeName.trim()) {
      setErrorMessage('Please enter your Store / Company Name.');
      return;
    }
    if (!ownerName.trim()) {
      setErrorMessage('Please enter the Owner Full Name.');
      return;
    }
    if (!email.trim()) {
      setErrorMessage('Please enter your Email Address.');
      return;
    }
    if (!phoneDigits.trim() || phoneDigits.length !== 10) {
      setErrorMessage('Please enter your 10-digit mobile number (e.g. 1712345678).');
      return;
    }
    if (!password) {
      setErrorMessage('Please set an Account Password.');
      return;
    }
    if (!isPasswordValid) {
      setErrorMessage('Password does not meet all security requirements. Please verify all 5 checklist rules below.');
      return;
    }
    if (password !== confirmPassword) {
      setErrorMessage('Passwords do not match. Please verify both password fields.');
      return;
    }

    setIsSubmitting(true);
    try {
      const fullPhoneNumber = `+880${phoneDigits.trim()}`;
      const res = await register({
        name: ownerName.trim(),
        store_name: storeName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role: 'seller',
        phone: fullPhoneNumber,
        business_type: currentCategory.key,
      });

      if (res.success && res.requiresOtp && res.phone) {
        setOtpPhone(res.phone);
        setOtpPhoneMasked(res.phoneMasked || res.phone);
        setOtpExpiresIn(res.expiresInMinutes || 15);
        setOtpCooldown(res.cooldownSeconds || 60);
        setOtpSuccessMessage(res.message || `Verification OTP sent to ${res.phoneMasked || res.phone}.`);
        setOtpStep(true);
        if (onShowToast) {
          onShowToast('Verification OTP sent to your mobile number!');
        }
      } else if (res.success) {
        if (onShowToast) {
          onShowToast(`Seller account registered successfully as ${currentCategory.key}! Redirecting to seller dashboard...`);
        }
        const targetPage = `seller-${category}-dashboard`;
        const targetUrl = `/seller/${category}/dashboard`;
        onNavigatePage(targetPage, targetUrl);
      } else {
        setErrorMessage(res.error || 'Failed to complete seller registration.');
      }
    } catch {
      setErrorMessage('An unexpected network error occurred during seller registration.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVerifySellerOtp = async (otpCode: string) => {
    setErrorMessage('');
    setOtpSuccessMessage(null);
    setIsSubmitting(true);
    try {
      const res = await verifyRegistrationOtp(otpPhone, otpCode);
      if (res.success && res.user) {
        if (onShowToast) {
          onShowToast(`Mobile verified! Seller account activated as ${currentCategory.key}.`);
        }
        const targetPage = `seller-${category}-dashboard`;
        const targetUrl = `/seller/${category}/dashboard`;
        onNavigatePage(targetPage, targetUrl);
      } else {
        setErrorMessage(res.error || 'Invalid or expired OTP.');
      }
    } catch {
      setErrorMessage('Network error during OTP verification.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResendSellerOtp = async (): Promise<boolean> => {
    setErrorMessage('');
    setOtpSuccessMessage(null);
    setOtpResending(true);
    try {
      const res = await resendOtp(otpPhone, 'registration');
      if (res.success) {
        setOtpExpiresIn(res.expiresInMinutes || 15);
        setOtpCooldown(res.cooldownSeconds || 60);
        setOtpSuccessMessage(res.message || 'A new verification code has been sent.');
        if (onShowToast) onShowToast('OTP resent successfully.');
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

  return (
    <div className="relative min-h-[calc(100vh-70px)] overflow-hidden bg-[#F4FBF9] py-6 sm:py-10 font-sans">
      <div className="pointer-events-none absolute -left-28 -top-28 h-80 w-80 rounded-full bg-[#DDF6F1] blur-3xl" />
      <div className="pointer-events-none absolute -bottom-36 -right-24 h-96 w-96 rounded-full bg-[#DDF6F1]/80 blur-3xl" />

      <div className="relative mx-auto max-w-[1440px] px-3 sm:px-6 lg:px-8">
        {/* Breadcrumb and category navigation */}
        <div className="mb-5 flex flex-wrap items-center justify-between gap-3 px-1">
          <div className="flex items-center gap-2 text-xs font-medium text-slate-500">
            <button onClick={() => onNavigatePage('home', '/')} className="transition-colors hover:text-[#008080]">Home</button>
            <span className="text-slate-300">/</span>
            <button onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')} className="transition-colors hover:text-[#008080]">Become a Seller</button>
            <span className="text-slate-300">/</span>
            <span className="font-semibold text-[#008080]">{currentCategory.key} Registration</span>
          </div>
          <button
            onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
            className="inline-flex items-center gap-1.5 rounded-full border border-[#D4E9E5] bg-white px-4 py-2 text-xs font-bold text-slate-600 shadow-sm transition-all hover:border-[#008080] hover:text-[#008080]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Change Category
          </button>
        </div>

        {/* Seller registration mockup-inspired split card */}
        <div className="grid overflow-hidden rounded-[30px] border border-[#D8EFEB] bg-white shadow-[0_22px_70px_rgba(15,91,83,0.12)] lg:min-h-[790px] lg:grid-cols-[0.92fr_1.08fr]">
          {/* Brand / visual panel */}
          <section className="relative isolate flex min-h-[390px] flex-col overflow-hidden bg-gradient-to-br from-[#F2FCFA] via-[#E7F8F5] to-[#CFF1EC] px-7 py-8 sm:px-10 sm:py-10 lg:min-h-full lg:px-12 lg:py-12">
            <div className="pointer-events-none absolute -left-20 -top-24 h-72 w-72 rounded-full border-[34px] border-[#BCEAE3]/70" />
            <div className="pointer-events-none absolute -right-20 top-24 h-64 w-64 rounded-full bg-white/50 blur-2xl" />
            <div className="relative z-10 flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#00A69A] to-[#006F6B] text-white shadow-lg shadow-[#008080]/20">
                <ShoppingBag className="h-7 w-7" />
              </div>
              <div>
                <div className="text-xl font-extrabold tracking-tight text-[#006F6B] sm:text-2xl">AR Market BD</div>
                <div className="text-xs font-semibold tracking-[0.18em] text-[#438C85]">BUY · SELL · GROW</div>
              </div>
            </div>

            <div className="relative z-10 mt-10 max-w-lg lg:mt-14">
              <p className="mb-2 text-xs font-extrabold uppercase tracking-[0.2em] text-[#008C82]">Grow with us</p>
              <h1 className="font-display text-5xl font-black leading-[0.98] tracking-tight text-[#10283B] sm:text-6xl">
                Become a
                <span className="mt-1 block bg-gradient-to-r from-[#00A69A] to-[#006F6B] bg-clip-text text-transparent">Seller</span>
              </h1>
              <p className="mt-5 max-w-sm text-base leading-7 text-slate-600">
                Grow your business with AR Market BD.
              </p>
              <div className="mt-6 space-y-3 text-sm font-semibold text-slate-700">
                {['Reach More Customers', 'Grow Your Brand', 'Sell with Confidence'].map((item) => (
                  <div key={item} className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#00998F] text-white shadow-sm">
                      <Check className="h-4 w-4" />
                    </span>
                    {item}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative mt-auto flex min-h-[230px] items-end justify-center pt-8 sm:min-h-[270px] lg:min-h-[300px]">
              <div className="absolute bottom-3 h-32 w-[85%] rounded-[50%] bg-[#A8E4DA]/70 blur-2xl" />
              <div className="relative z-10 w-full max-w-[430px] overflow-hidden rounded-[26px] border border-white/80 bg-white/65 p-3 shadow-[0_18px_45px_rgba(0,105,96,0.12)] backdrop-blur-sm">
                <div className="flex items-center gap-3 rounded-2xl bg-white/90 px-4 py-3">
                  <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-[#E3F7F3] text-[#008078]">
                    <CategoryIcon className="h-6 w-6" />
                  </div>
                  <div>
                    <div className="text-sm font-extrabold text-slate-800">Your Store</div>
                    <div className="text-xs font-medium text-slate-500">Your Platform to Grow</div>
                  </div>
                  <ShieldCheck className="ml-auto h-6 w-6 text-[#008C82]" />
                </div>
                <div className="mt-3 grid grid-cols-3 gap-2">
                  <div className="h-16 rounded-xl bg-gradient-to-br from-[#DDF7F2] to-[#BCEAE3]" />
                  <div className="h-16 rounded-xl bg-gradient-to-br from-[#F1FBF9] to-[#CDEFE9]" />
                  <div className="h-16 rounded-xl bg-gradient-to-br from-[#D5F2ED] to-[#A9E2D9]" />
                </div>
              </div>
            </div>
            <div className="pointer-events-none absolute bottom-0 left-0 h-2 w-full bg-gradient-to-r from-[#42C8BA] via-[#008C82] to-[#B5EEE6]" />
          </section>

          {/* Registration form panel */}
          <section className="relative bg-white px-5 py-8 sm:px-9 sm:py-10 lg:px-12 lg:py-12">
            <div className="mx-auto max-w-[560px]">
              <div className="mb-7 text-center">
                <div className="mx-auto mb-4 flex h-[76px] w-[76px] items-center justify-center rounded-full border-[6px] border-[#E7F8F5] bg-[#D9F5F0] text-[#007F78] shadow-sm">
                  <Store className="h-9 w-9" />
                </div>
                <h2 className="font-display text-3xl font-extrabold tracking-tight text-[#10283B] sm:text-[34px]">Seller Registration</h2>
                <p className="mt-2 text-sm text-slate-500">Fill in the details to start selling on AR Market BD</p>
                <div className="mx-auto mt-4 h-px w-4/5 bg-gradient-to-r from-transparent via-[#BCEAE3] to-transparent" />
              </div>

            {errorMessage && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-xs font-semibold flex items-center gap-2.5 animate-in fade-in duration-200">
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                <span>{errorMessage}</span>
              </div>
            )}

            {otpStep ? (
              <OtpInputBoxes
                title={`Verify ${currentCategory.key} Mobile Number`}
                subtitle="Enter the 6-digit SMS code to verify your mobile number and activate your merchant account."
                phoneMasked={otpPhoneMasked}
                expiresInMinutes={otpExpiresIn}
                initialCooldownSeconds={otpCooldown}
                loading={isSubmitting}
                resending={otpResending}
                errorMessage={null}
                successMessage={otpSuccessMessage}
                submitLabel="Verify & Activate Seller Account"
                onVerify={handleVerifySellerOtp}
                onResend={handleResendSellerOtp}
                onBack={() => {
                  setOtpStep(false);
                  setErrorMessage('');
                  setOtpSuccessMessage(null);
                }}
                backLabel="Edit merchant details"
              />
            ) : (
            <form onSubmit={handleRegisterSubmit} className="space-y-4">
              
              {/* 1. BUSINESS TYPE (LOCKED FIELD) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-extrabold uppercase tracking-wider text-slate-700">
                    BUSINESS TYPE <span className="text-rose-500">*</span>
                  </label>
                  <span className="inline-flex items-center gap-1 text-[10px] font-bold text-amber-700 bg-amber-50 px-2 py-0.5 rounded-md border border-amber-200">
                    <Lock className="w-3 h-3 text-amber-600" />
                    <span>LOCKED & VERIFIED</span>
                  </span>
                </div>

                <div className="relative">
                  <input
                    type="text"
                    readOnly
                    disabled
                    value={`${currentCategory.key} (${currentCategory.badge})`}
                    className="w-full rounded-full border border-[#D7ECE9] bg-[#F8FCFB] px-5 py-4 pr-12 text-sm font-bold text-slate-800 cursor-not-allowed select-none shadow-sm"
                  />
                  <Lock className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2" />
                </div>
                <p className="text-[11px] text-slate-500 mt-1.5 flex items-center gap-1">
                  <span>To change business type, click</span>
                  <button
                    type="button"
                    onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
                    className="text-[#008080] font-bold hover:underline cursor-pointer"
                  >
                    Change Category
                  </button>
                  <span>to return to the category selection page.</span>
                </p>
              </div>

              {/* 2. Store / Company Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Store / Company Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={storeName}
                    onChange={(e) => setStoreName(e.target.value)}
                    placeholder={`e.g. ${currentCategory.key} BD Trading Ltd.`}
                    className="w-full rounded-full border border-[#D7ECE9] bg-[#FBFEFD] py-4 pl-12 pr-5 text-sm text-slate-800 placeholder:text-slate-400 shadow-sm transition-all focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/10"
                  />
                </div>
              </div>

              {/* 3. Owner Full Name (NEW FIELD DIRECTLY BELOW STORE NAME) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Owner Full Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Md Tariqul Islam"
                    className="w-full rounded-full border border-[#D7ECE9] bg-[#FBFEFD] py-4 pl-12 pr-5 text-sm text-slate-800 placeholder:text-slate-400 shadow-sm transition-all focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/10"
                  />
                </div>
              </div>

              {/* 4. Email Address */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1.5">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seller@armarketbd.com"
                    className="w-full rounded-full border border-[#D7ECE9] bg-[#FBFEFD] py-4 pl-12 pr-5 text-sm text-slate-800 placeholder:text-slate-400 shadow-sm transition-all focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/10"
                  />
                </div>
              </div>

              {/* 5. Mobile Number (Country Code +880 Prefix Badge, 10 Digits Input) */}
              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label className="block text-xs font-bold text-slate-700">
                    Mobile Number <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[10px] font-semibold text-slate-400">
                    {phoneDigits.length}/10 Digits
                  </span>
                </div>
                <div className="relative">
                  <div className="absolute left-3.5 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
                    <Phone className="w-4 h-4 text-slate-400" />
                    <span className="text-xs font-extrabold text-[#008080] bg-teal-50 px-2 py-0.5 rounded-lg border border-teal-200 shadow-2xs">
                      880
                    </span>
                  </div>
                  <input
                    type="tel"
                    required
                    maxLength={10}
                    value={phoneDigits}
                    onChange={handlePhoneChange}
                    placeholder="1712345678"
                    className="w-full rounded-full border border-[#D7ECE9] bg-[#FBFEFD] py-4 pl-28 pr-5 text-sm font-mono font-semibold text-slate-800 shadow-sm transition-all focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/10"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Prefix +880 is locked. Type remaining 10 digits (e.g. 1712345678).
                </p>
              </div>

              {/* 6 & 7. Set Password & Confirm Password (With Show/Hide Toggle) */}
              <div className="grid grid-cols-1 gap-4">
                {/* Set Password */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Set Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-full border border-[#D7ECE9] bg-[#FBFEFD] py-4 pl-12 pr-11 text-sm text-slate-800 shadow-sm transition-all focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                {/* Confirm Password */}
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1.5">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full rounded-full border border-[#D7ECE9] bg-[#FBFEFD] py-4 pl-12 pr-11 text-sm text-slate-800 shadow-sm transition-all focus:border-[#008080] focus:outline-none focus:ring-2 focus:ring-[#008080]/10"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 transition-colors cursor-pointer"
                      title={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Live Password Requirements Checklist */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-2xl space-y-1.5">
                <span className="block text-[11px] font-bold text-slate-700 uppercase tracking-wider">
                  Password Security Requirements:
                </span>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 text-[11px]">
                  <div className={`flex items-center gap-1.5 ${hasMinLength ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    {hasMinLength ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    <span>Minimum 8 characters in length</span>
                  </div>

                  <div className={`flex items-center gap-1.5 ${hasUppercase ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    {hasUppercase ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    <span>At least 1 uppercase letter (A-Z)</span>
                  </div>

                  <div className={`flex items-center gap-1.5 ${hasLowercase ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    {hasLowercase ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    <span>At least 1 lowercase letter (a-z)</span>
                  </div>

                  <div className={`flex items-center gap-1.5 ${hasNumber ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    {hasNumber ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    <span>At least 1 number (0-9)</span>
                  </div>

                  <div className={`flex items-center gap-1.5 sm:col-span-2 ${hasSpecialChar ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    {hasSpecialChar ? <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" /> : <X className="w-3.5 h-3.5 text-slate-400 shrink-0" />}
                    <span>At least 1 special character (@, #, $, %, etc.)</span>
                  </div>
                </div>
              </div>

              {/* 8. Verify & Register Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !isPasswordValid}
                  className="w-full rounded-full bg-gradient-to-r from-[#00A69A] to-[#006F6B] px-6 py-4 text-sm font-extrabold text-white shadow-[0_10px_24px_rgba(0,128,128,0.22)] transition-all hover:-translate-y-0.5 hover:shadow-[0_14px_28px_rgba(0,128,128,0.28)] flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  {isSubmitting ? (
                    <span>Verifying & Registering Account...</span>
                  ) : (
                    <>
                      <span>Verify & Register</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>

            </form>
            )}



              <div className="mt-7 flex items-center gap-3 border-t border-[#E7F1EF] pt-5 text-xs leading-5 text-slate-500">
                <ShieldCheck className="h-5 w-5 shrink-0 text-[#008C82]" />
                <span>Protected with AR Market BD secure registration and encrypted account verification.</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
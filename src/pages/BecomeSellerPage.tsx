import React, { useState } from 'react';
import {
  ShoppingBag,
  Building2,
  Globe,
  CheckCircle2,
  ArrowRight,
  ShieldCheck,
  Store,
  Layers,
  Sparkles,
  Users,
  Lock,
  ArrowLeft,
  X,
  Eye,
  EyeOff,
  User,
  Phone,
  Mail,
  Check,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { OtpInputBoxes } from '../components/OtpInputBoxes';
import retailerImage from '../assets/images/seller-retailer.webp';
import wholesalerImage from '../assets/images/seller-wholesaler.webp';
import importerImage from '../assets/images/seller-importer.webp';



interface BecomeSellerPageProps {
  onNavigatePage: (pageId: string, urlPath?: string) => void;
  onOpenAuthModal?: (mode?: 'signin' | 'register', role?: 'buyer' | 'seller') => void;
  onShowToast?: (msg: string) => void;
}

export const BecomeSellerPage: React.FC<BecomeSellerPageProps> = ({
  onNavigatePage,
  onOpenAuthModal,
  onShowToast,
}) => {
  const { user, isAuthenticated, register, verifyRegistrationOtp, resendOtp } = useAuth();

  // Redirect authenticated users away from seller onboarding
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
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [isRegisterOpen, setIsRegisterOpen] = useState(false);

  // Form State
  const [businessType, setBusinessType] = useState('Wholesaler');
  const [companyName, setCompanyName] = useState('');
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

  const handlePhoneChange = (e: React.ChangeEvent<HTMLInputElement>) => {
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

  const handleGetStarted = (categoryKey: string) => {
    const key = categoryKey.toLowerCase();
    if (key === 'retailer') {
      onNavigatePage('register-retailer', '/register/retailer');
    } else if (key === 'wholesaler') {
      onNavigatePage('register-wholesaler', '/register/wholesaler');
    } else if (key === 'importer') {
      onNavigatePage('register-importer', '/register/importer');
    } else {
      onNavigatePage('register-wholesaler', '/register/wholesaler');
    }
  };

  const handleRegisterSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage('');

    if (!companyName.trim()) {
      setErrorMessage('Please enter your Store / Company Name.');
      return;
    }
    if (!ownerName.trim()) {
      setErrorMessage('Please enter the Owner Full Name.');
      return;
    }
    if (!email.trim()) {
      setErrorMessage('Please enter your Business Email Address.');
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
      setErrorMessage('Password must satisfy all security requirements (8+ chars, uppercase, lowercase, number, special char).');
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
        store_name: companyName.trim(),
        email: email.trim().toLowerCase(),
        password,
        role: 'seller',
        phone: fullPhoneNumber,
        business_type: businessType,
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
          onShowToast(`Seller account registered successfully as ${businessType}! Redirecting to seller dashboard...`);
        }
        setIsRegisterOpen(false);
        const catKey = businessType.toLowerCase();
        onNavigatePage(`seller-${catKey}-dashboard`, `/seller/${catKey}/dashboard`);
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
          onShowToast(`Mobile verified! Seller account activated as ${businessType}.`);
        }
        setIsRegisterOpen(false);
        setOtpStep(false);
        const catKey = businessType.toLowerCase();
        onNavigatePage(`seller-${catKey}-dashboard`, `/seller/${catKey}/dashboard`);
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

  const categories = [
    {
      key: 'Retailer',
      title: 'Retailer',
      icon: ShoppingBag,
      image: retailerImage,
    },
    {
      key: 'Wholesaler',
      title: 'Wholesaler',
      icon: Building2,
      image: wholesalerImage,
    },
    {
      key: 'Importer',
      title: 'Importer',
      icon: Globe,
      image: importerImage,
    },
  ] as const;

  const categoryDetails: Record<
    (typeof categories)[number]['key'],
    { tag: string; description: string; capabilities: string[]; header: string }
  > = {
    Retailer: {
      tag: 'B2C DIRECT SALES',
      description:
        'Ideal for individual artisans, boutiques, and retail brand owners selling single units directly to consumers across Bangladesh.',
      capabilities: [
        'Direct-to-consumer digital storefront',
        'Flexible single-unit pricing & instant checkout',
        'Automated nationwide courier logistics integration',
        'Standard Escrow Payment Protection on delivery',
      ],
      header: 'from-[#009688] to-[#00695C]',
    },
    Wholesaler: {
      tag: 'B2B WHOLESALE & FACTORY',
      description:
        'Designed for manufacturers, mills, and large-scale distributors offering bulk volume pricing and Minimum Order Quantity (MOQ) controls.',
      capabilities: [
        'Custom Minimum Order Quantity (MOQ) rules',
        'Tiered volume pricing & bulk quote requests',
        'Verified corporate & merchant buyer inquiries',
        'Milestone-based Escrow payment protection',
      ],
      header: 'from-[#008577] to-[#004D40]',
    },
  ] as const;

  const categoryDetails: Record<(typeof categories)[number]['title'], {
    tag: string;
    description: string;
    capabilities: string[];
    header: string;
  }> = {
    Retailer: {
      tag: 'B2C DIRECT SALES',
      description: 'Ideal for individual artisans, boutiques, and retail brand owners selling single units directly to consumers across Bangladesh.',
      capabilities: [
        'Direct-to-consumer digital storefront',
        'Flexible single-unit pricing & instant checkout',
        'Automated nationwide courier logistics integration',
        'Standard Escrow Payment Protection on delivery',
      ],
      header: 'from-[#009688] to-[#00695C]',
    },
    Wholesaler: {
      tag: 'B2B WHOLESALE & FACTORY',
      description: 'Designed for manufacturers, mills, and large-scale distributors offering bulk volume pricing and Minimum Order Quantity (MOQ) controls.',
      capabilities: [
        'Custom Minimum Order Quantity (MOQ) rules',
        'Tiered volume pricing & bulk quote requests',
        'Verified corporate & merchant buyer inquiries',
        'Milestone-based Escrow payment protection',
      ],
      header: 'from-[#008577] to-[#004D40]',
    },
    Importer: {
      tag: 'CROSS-BORDER & IMPORTS',
      description: 'Tailored for international trade agents, foreign suppliers, and customs-cleared distributors bringing imported goods to local markets.',
      capabilities: [
        'Verified Customs-Cleared Vendor Badge',
        'Foreign trade license verification badge',
        'Bulk regional distribution channel access',
        'Multi-currency price listing & port logistics support',
      ],
      header: 'from-[#1E293B] to-[#020617]',
    },
  };

  return (
    <div className="relative min-h-[calc(100vh-200px)] overflow-hidden bg-[#F7FCFB] py-10 font-sans sm:py-12">
      <div className="pointer-events-none absolute -left-[270px] -top-[300px] h-[720px] w-[720px] rounded-full border-[42px] border-[#B8EFE8]/80" />
      <div className="pointer-events-none absolute -left-[215px] -top-[245px] h-[610px] w-[610px] rounded-full border-[34px] border-[#D5F7F2]/90" />
      <div className="pointer-events-none absolute -right-[270px] -top-[310px] h-[720px] w-[720px] rounded-full border-[42px] border-[#B8EFE8]/80" />
      <div className="pointer-events-none absolute -bottom-[440px] -right-[260px] h-[760px] w-[760px] rounded-full border-[48px] border-[#B8EFE8]/80" />
      <div className="pointer-events-none absolute right-[4.5%] top-[14%] h-36 w-44 opacity-70 [background-image:radial-gradient(#65D3C9_2.7px,transparent_2.7px)] [background-size:26px_26px]" />
      <div className="pointer-events-none absolute bottom-[7%] left-[4%] h-28 w-44 opacity-70 [background-image:radial-gradient(#65D3C9_2.7px,transparent_2.7px)] [background-size:26px_26px]" />

      <div className="relative mx-auto max-w-[1600px] px-5 sm:px-7 lg:px-10">
        <div className="mx-auto mb-10 max-w-3xl text-center sm:mb-12">
          <div className="inline-flex items-center gap-2 rounded-full border-2 border-[#20B9AA] bg-white/95 px-5 py-2 text-[12px] font-extrabold uppercase tracking-[0.015em] text-[#087F78] shadow-[0_2px_8px_rgba(0,128,120,0.06)]">
            <ShieldCheck className="h-5 w-5 fill-[#0AA995] text-white" strokeWidth={2.5} />
            <span>AR MARKET BD SELLER PROGRAM</span>
          </div>
          <h1 className="mt-5 font-display text-[36px] font-extrabold leading-[1.12] tracking-[-0.035em] text-[#164B6A] sm:text-[48px] lg:text-[58px]">
            Choose Seller Category
          </h1>
        </div>

        <div className="mx-auto grid max-w-[1490px] grid-cols-1 gap-6 pb-3 sm:grid-cols-2 lg:grid-cols-3 lg:gap-7">
          {categories.map((cat) => {
            const IconComp = cat.icon;
            const details = categoryDetails[cat.title];
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => handleGetStarted(cat.key)}
                aria-label={`Continue as ${cat.title}`}
                className="group relative aspect-[1.13/1] min-h-[340px] w-full overflow-hidden rounded-[30px] border-2 border-[#D5F2ED] bg-white shadow-[0_12px_28px_rgba(0,130,120,0.13)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_18px_34px_rgba(0,130,120,0.2)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#008F85]/25 sm:min-h-[360px]"
              >
                <img
                  src={cat.image}
                  alt={cat.title}
                  className="absolute inset-0 h-full w-full object-cover"
                  draggable={false}
                />
              </button>
            );
          })}
        </div>
      </div>

      {/* Seller Category Registration Form Modal */}
      {isRegisterOpen && selectedCategory && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-xs animate-in fade-in duration-200">
          <div className="bg-white rounded-3xl shadow-2xl border border-slate-200 max-w-lg w-full p-6 sm:p-8 relative overflow-hidden animate-in zoom-in-95 duration-150">
            {/* Modal Close Button */}
            <button
              onClick={() => setIsRegisterOpen(false)}
              className="absolute top-5 right-5 p-2 text-slate-400 hover:text-slate-600 rounded-full hover:bg-slate-100 transition-colors cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>

            {/* Header */}
            <div className="mb-6">
              <span className="inline-block px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#008080]/10 text-[#008080] border border-[#008080]/20 uppercase tracking-wider mb-2">
                {selectedCategory} Merchant Account
              </span>
              <h3 className="text-2xl font-bold text-slate-900 font-display">
                Register as {selectedCategory}
              </h3>
              <p className="text-xs text-slate-500 mt-1">
                Fill in your details to create your verified {selectedCategory.toLowerCase()} seller account.
              </p>
            </div>

            {errorMessage && (
              <div className="p-3 mb-4 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-semibold">
                {errorMessage}
              </div>
            )}

            {/* Registration Form or OTP Verification */}
            {otpStep ? (
              <OtpInputBoxes
                title={`Verify ${businessType} Mobile Number`}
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
              {/* 1. Business Type (Dynamic based on selection) */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  BUSINESS TYPE <span className="text-rose-500">*</span>
                </label>
                <select
                  value={businessType}
                  onChange={(e) => setBusinessType(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-xs font-semibold rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080] bg-slate-50 text-slate-800 cursor-pointer"
                >
                  <option value="Retailer">Retailer (B2C Direct Sales)</option>
                  <option value="Wholesaler">Wholesaler (B2B Bulk & Factory)</option>
                  <option value="Importer">Importer (Cross-Border & Imports)</option>
                </select>
              </div>

              {/* 2. Store / Company Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Store / Company Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Store className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={companyName}
                    onChange={(e) => setCompanyName(e.target.value)}
                    placeholder={`e.g. ${businessType} BD Trading Ltd.`}
                    className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                  />
                </div>
              </div>

              {/* 3. Owner Full Name */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Owner Full Name <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <User className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="text"
                    required
                    value={ownerName}
                    onChange={(e) => setOwnerName(e.target.value)}
                    placeholder="e.g. Md Tariqul Islam"
                    className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                  />
                </div>
              </div>

              {/* 4. Email Address */}
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Email Address <span className="text-rose-500">*</span>
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="seller@armarketbd.com"
                    className="w-full pl-9 pr-3 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                  />
                </div>
              </div>

              {/* 5. Mobile Number */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="block text-xs font-bold text-slate-700">
                    Mobile Number <span className="text-rose-500">*</span>
                  </label>
                  <span className="text-[10px] font-semibold text-slate-400">{phoneDigits.length}/10 Digits</span>
                </div>
                <div className="relative">
                  <div className="absolute left-3 top-1/2 -translate-y-1/2 flex items-center gap-1.5 pointer-events-none">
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
                    onChange={handlePhoneChange}
                    placeholder="1712345678"
                    className="w-full pl-24 pr-3 py-2.5 text-xs font-mono font-semibold rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                  />
                </div>
                <p className="text-[11px] text-slate-500 mt-1">
                  Prefix +880 is locked. Type remaining 10 digits (e.g. 1712345678).
                </p>
              </div>

              {/* 6 & 7. Set Password & Confirm Password */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Set Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showPassword ? 'text' : 'password'}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-9 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword(!showPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title={showPassword ? 'Hide password' : 'Show password'}
                    >
                      {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>

                <div>
                  <label className="block text-xs font-bold text-slate-700 mb-1">
                    Confirm Password <span className="text-rose-500">*</span>
                  </label>
                  <div className="relative">
                    <Lock className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                    <input
                      type={showConfirmPassword ? 'text' : 'password'}
                      required
                      value={confirmPassword}
                      onChange={(e) => setConfirmPassword(e.target.value)}
                      placeholder="••••••••"
                      className="w-full pl-9 pr-9 py-2.5 text-xs rounded-xl border border-slate-300 focus:outline-none focus:border-[#008080] focus:ring-1 focus:ring-[#008080]"
                    />
                    <button
                      type="button"
                      onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 cursor-pointer"
                      title={showConfirmPassword ? 'Hide password' : 'Show password'}
                    >
                      {showConfirmPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                    </button>
                  </div>
                </div>
              </div>

              {/* Password Requirements Checklist */}
              <div className="p-3 bg-slate-50 border border-slate-200 rounded-xl space-y-1 text-[10px]">
                <div className="grid grid-cols-2 gap-1">
                  <span className={`flex items-center gap-1 ${hasMinLength ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    <Check className="w-3 h-3" /> Min 8 chars
                  </span>
                  <span className={`flex items-center gap-1 ${hasUppercase ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    <Check className="w-3 h-3" /> 1 uppercase
                  </span>
                  <span className={`flex items-center gap-1 ${hasLowercase ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    <Check className="w-3 h-3" /> 1 lowercase
                  </span>
                  <span className={`flex items-center gap-1 ${hasNumber ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    <Check className="w-3 h-3" /> 1 number
                  </span>
                  <span className={`flex items-center gap-1 col-span-2 ${hasSpecialChar ? 'text-emerald-700 font-bold' : 'text-slate-500'}`}>
                    <Check className="w-3 h-3" /> 1 special character (@, #, $, %, etc.)
                  </span>
                </div>
              </div>

              {/* 8. Verify & Register Button */}
              <div className="pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting || !isPasswordValid}
                  className="w-full py-3.5 px-4 bg-[#008080] hover:bg-[#006666] text-white font-bold text-xs rounded-xl shadow-md shadow-[#008080]/20 transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                >
                  {isSubmitting ? (
                    <span>Verifying & Registering Merchant Account...</span>
                  ) : (
                    <>
                      <span>Verify & Register</span>
                      <ArrowRight className="w-4 h-4" />
                    </>
                  )}
                </button>
              </div>

              <p className="text-[10px] text-slate-400 text-center pt-2">
                By registering, you agree to AR Market BD Seller Merchant Terms, Escrow Agreements, and Security Policies.
              </p>
            </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};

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

const sellerCategoryReferenceSprite = 'data:image/webp;base64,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';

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
    },
    {
      key: 'Wholesaler',
      title: 'Wholesaler',
      icon: Building2,
    },
    {
      key: 'Importer',
      title: 'Importer',
      icon: Globe,
    },
  ];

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
            const position = cat.key === 'Retailer' ? '0%' : cat.key === 'Wholesaler' ? '50%' : '100%';
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => handleGetStarted(cat.key)}
                aria-label={`Continue as ${cat.title}`}
                className="group relative aspect-[1.13/1] min-h-[340px] w-full overflow-hidden rounded-[30px] border-2 border-[#D5F2ED] bg-white shadow-[0_12px_28px_rgba(0,130,120,0.13)] transition-all duration-200 hover:-translate-y-1 hover:shadow-[0_18px_34px_rgba(0,130,120,0.2)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#008F85]/25 sm:min-h-[360px]"
              >
                <span
                  className="absolute inset-0 block"
                  style={{
                    backgroundImage: `url(${sellerCategoryReferenceSprite})`,
                    backgroundRepeat: 'no-repeat',
                    backgroundSize: '300% 100%',
                    backgroundPosition: `${position} center`,
                  }}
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

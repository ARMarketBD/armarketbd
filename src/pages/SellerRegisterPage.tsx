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
  const [isPasswordHintOpen, setIsPasswordHintOpen] = useState(false);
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
    <div className="relative min-h-[calc(100vh-70px)] overflow-hidden bg-[#F4FBFA] px-3 py-6 font-sans sm:px-5 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute -left-36 -top-36 h-[520px] w-[520px] rounded-full bg-[#DDF6F2] opacity-80 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-44 -right-32 h-[600px] w-[600px] rounded-full bg-[#D9F4EF] opacity-70 blur-3xl" />

      <div className="relative mx-auto w-full max-w-[1120px]">
        <div className="mb-4 flex items-center justify-between gap-3 px-2 text-xs text-slate-500">
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={() => onNavigatePage('home', '/')} className="hover:text-[#00877F]">Home</button>
            <span>/</span>
            <button onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')} className="font-semibold text-[#00877F] hover:underline">Become a Seller</button>
            <span>/</span>
            <span>{currentCategory.key} Registration</span>
          </div>
          <button
            onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
            className="inline-flex shrink-0 items-center gap-2 rounded-full border border-[#C8E7E2] bg-white/90 px-4 py-2.5 font-semibold text-slate-600 shadow-sm transition hover:border-[#00877F] hover:text-[#00877F]"
          >
            <ArrowLeft className="h-4 w-4" /> Change Category
          </button>
        </div>

        <div className="grid w-full overflow-hidden rounded-[30px] border border-[#C8EAE5] bg-white shadow-[0_24px_70px_rgba(0,105,96,0.13)] lg:min-h-[1020px] lg:grid-cols-[0.48fr_0.52fr]">
          {/* LEFT: AR MARKET BD BRAND PANEL */}
          <section className="relative isolate flex min-h-[650px] flex-col overflow-hidden bg-gradient-to-br from-[#F0FCFA] via-[#E5F8F5] to-[#D7F3EF] px-7 py-9 sm:px-10 sm:py-11 lg:min-h-full lg:px-12 lg:py-12">
            <div className="pointer-events-none absolute -left-28 -top-28 h-[430px] w-[430px] rounded-full border-[48px] border-[#B8EAE3]/55" />
            <div className="pointer-events-none absolute -right-28 top-28 h-[360px] w-[360px] rounded-full bg-white/65 blur-2xl" />
            <div className="pointer-events-none absolute bottom-0 left-0 h-[42%] w-full bg-gradient-to-t from-[#A8E5DC]/55 to-transparent" />
            <div className="relative z-10 flex items-center gap-4">
              <div className="flex h-[58px] w-[58px] items-center justify-center rounded-[18px] bg-gradient-to-br from-[#16A99E] to-[#00736D] text-white shadow-[0_10px_24px_rgba(0,128,128,0.22)]">
                <svg viewBox="0 0 48 48" className="h-9 w-9" fill="none" aria-hidden="true">
                  <path d="M13 17.5h22l2.8 24H10.2l2.8-24Z" fill="white" fillOpacity=".16" stroke="white" strokeWidth="2.6" strokeLinejoin="round"/>
                  <path d="M17 19v-5.2a7 7 0 0 1 14 0V19" stroke="white" strokeWidth="3" strokeLinecap="round"/>
                  <path d="M18 25.5c1.6 2.3 3.6 3.5 6 3.5s4.4-1.2 6-3.5" stroke="white" strokeWidth="2.2" strokeLinecap="round"/>
                  <path d="m14 18 20 0" stroke="white" strokeWidth="1.4" strokeLinecap="round" opacity=".75"/>
                </svg>
              </div>
              <div>
                <div className="text-[27px] font-extrabold leading-tight tracking-tight text-[#087C75] sm:text-[30px]">AR Market BD</div>
                <div className="mt-1 text-[13px] font-semibold tracking-[0.16em] text-[#398E87]">Buy · Sell · Grow</div>
              </div>
            </div>

            <div className="relative z-10 mt-16 max-w-[440px] sm:mt-20 lg:mt-24">
              <h1 className="font-display text-[54px] font-black leading-[0.98] tracking-[-0.045em] text-[#10283B] sm:text-[64px] lg:text-[70px]">
                Become a
                <span className="mt-1 block text-[76px] leading-[0.98] text-[#078D83] sm:text-[88px] lg:text-[100px]">Seller</span>
              </h1>
              <div className="ml-2 mt-3 h-[5px] w-[78%] -rotate-[4deg] rounded-full bg-gradient-to-r from-[#0A9F94] to-transparent" />
              <p className="mt-8 max-w-[390px] text-[22px] leading-[1.55] text-slate-600 sm:text-[25px]">
                Grow your business with<br />AR Market BD
              </p>
              <div className="mt-7 space-y-4 text-[18px] font-medium text-slate-700 sm:text-[20px]">
                {['Reach More Customers', 'Grow Your Brand', 'Sell with Confidence'].map((item) => (
                  <div key={item} className="flex items-center gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#078F85] text-white shadow-sm">
                      <Check className="h-5 w-5" strokeWidth={3} />
                    </span>
                    {item}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative z-10 mt-auto -mx-7 flex min-h-[360px] items-end justify-center overflow-hidden pt-6 sm:-mx-10 sm:min-h-[420px] lg:-mx-12 lg:min-h-[470px]">
              <img
                src="/assets/seller-storefront.webp"
                alt="AR Market BD storefront with growth chart"
                className="block h-[360px] w-full max-w-none object-cover object-center sm:h-[420px] lg:h-[470px] [mask-image:linear-gradient(to_bottom,transparent_0%,black_12%,black_100%)]"
              />
            </div>
            <div className="pointer-events-none absolute bottom-0 left-0 h-3 w-full bg-gradient-to-r from-[#5BD1C4] via-[#008D83] to-[#B5EEE6]" />
          </section>

          {/* RIGHT: REGISTRATION FORM */}
          <section className="relative flex items-center bg-white px-5 py-10 sm:px-9 sm:py-12 lg:px-12 lg:py-14">
            <div className="mx-auto w-full max-w-[490px]">
              <div className="mb-8 text-center sm:mb-9">
                <div className="mx-auto mb-4 flex h-[92px] w-[92px] items-center justify-center rounded-full border-[7px] border-[#E5F8F5] bg-[#D8F5F0] text-[#087F78] shadow-[0_8px_22px_rgba(0,128,128,0.10)]">
                  <svg viewBox="0 0 64 64" className="h-14 w-14" fill="none" aria-hidden="true">
                    <path d="M13 27h38v26H13V27Z" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round"/>
                    <path d="M9 25 14 12h36l5 13" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round"/>
                    <path d="M9 25c0 5 8 7 11 1 3 6 10 6 12 0 3 6 10 6 12 0 3 6 11 4 11-1" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round"/>
                    <path d="M25 53V38h14v15M18 34h5m18 0h5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M17 12V8h30v4" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
                  </svg>
                </div>
                <h2 className="font-display text-[32px] font-extrabold leading-tight tracking-tight text-[#10283B] sm:text-[36px]">Seller Registration</h2>
                <p className="mt-2 text-[16px] text-slate-600 sm:text-[17px]">Fill in the details to start selling on AR Market BD</p>
                <div className="mx-auto mt-3 h-[2px] w-[82%] bg-gradient-to-r from-transparent via-[#B9E9E3] to-transparent" />
              </div>

              {errorMessage && (
                <div className="mb-4 flex items-center gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm font-semibold text-rose-800">
                  <AlertCircle className="h-5 w-5 shrink-0 text-rose-600" />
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
                  {/* BUSINESS TYPE */}
                  <div>
                    <div
                      aria-label={`${currentCategory.key} business type, locked`}
                      className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-[#BFE5DF] bg-[#FCFEFE] shadow-[0_2px_7px_rgba(0,90,80,0.04)]"
                    >
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-[#DDF7F2] text-[#07877E]">
                        <Building2 className="h-9 w-9" />
                      </div>
                      <div className="min-w-0 flex-1 px-5">
                        <div className="text-[14px] font-bold text-[#172B3D]">
                          BUSINESS TYPE <span className="text-rose-500">*</span>
                        </div>
                        <div className="mt-1 text-[16px] font-semibold text-[#172B3D]">
                          {currentCategory.key}
                        </div>
                      </div>
                      <Lock className="mr-5 h-5 w-5 shrink-0 text-[#07877E]" aria-label="Locked" />
                    </div>
                    <p className="mt-2 px-2 text-xs text-slate-500">
                      Business type is locked based on your selection on the Become a Seller page.
                    </p>
                  </div>

                  {/* STORE NAME */}
                  <div>
                    <label className="mb-2 block px-1 text-[14px] font-bold text-[#172B3D]">Store / Company Name <span className="text-rose-500">*</span></label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-[#BFE5DF] bg-[#FCFEFE] shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-[#078F85] focus-within:ring-2 focus-within:ring-[#078F85]/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-[#DDF7F2] text-[#07877E]"><Store className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <input type="text" required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Enter Store or Company Name" className="w-full bg-transparent text-[16px] font-semibold text-[#172B3D] outline-none placeholder:font-normal placeholder:text-slate-500" />
                      </div>
                    </div>
                  </div>

                  {/* OWNER NAME */}
                  <div>
                    <label className="mb-2 block px-1 text-[14px] font-bold text-[#172B3D]">Owner Full Name <span className="text-rose-500">*</span></label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-[#BFE5DF] bg-[#FCFEFE] shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-[#078F85] focus-within:ring-2 focus-within:ring-[#078F85]/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-[#DDF7F2] text-[#07877E]"><User className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <input type="text" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Enter Your Full Name" className="w-full bg-transparent text-[16px] font-semibold text-[#172B3D] outline-none placeholder:font-normal placeholder:text-slate-500" />
                      </div>
                    </div>
                  </div>

                  {/* EMAIL */}
                  <div>
                    <label className="mb-2 block px-1 text-[14px] font-bold text-[#172B3D]">Email Address <span className="text-rose-500">*</span></label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-[#BFE5DF] bg-[#FCFEFE] shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-[#078F85] focus-within:ring-2 focus-within:ring-[#078F85]/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-[#DDF7F2] text-[#07877E]"><Mail className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter Your Email Address" className="w-full bg-transparent text-[16px] font-semibold text-[#172B3D] outline-none placeholder:font-normal placeholder:text-slate-500" />
                      </div>
                    </div>
                  </div>

                  {/* MOBILE */}
                  <div>
                    <div className="mb-2 flex items-center justify-between px-1">
                      <label className="text-[14px] font-bold text-[#172B3D]">Mobile Number <span className="text-rose-500">*</span></label>
                      <span className="text-[11px] font-semibold text-slate-400">{phoneDigits.length}/10 Digits</span>
                    </div>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-[#BFE5DF] bg-[#FCFEFE] shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-[#078F85] focus-within:ring-2 focus-within:ring-[#078F85]/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-[#DDF7F2] text-[#07877E]"><Phone className="h-9 w-9" /></div>
                      <div className="flex min-w-0 flex-1 items-center gap-3 px-5">
                        <span className="rounded-lg bg-[#E8F8F5] px-2.5 py-1.5 text-[15px] font-bold text-[#07877E]">880</span>
                        <input type="tel" required maxLength={10} value={phoneDigits} onChange={handlePhoneChange} placeholder="Enter Your Mobile Number" className="w-full min-w-0 bg-transparent text-[16px] font-semibold text-[#172B3D] outline-none placeholder:font-normal placeholder:text-slate-500" />
                      </div>
                    </div>
                    <p className="mt-1.5 px-2 text-[11px] text-slate-500">Country code +880 is fixed. Enter the remaining 10 digits.</p>
                  </div>

                  {/* PASSWORD */}
                  <div className="relative">
                    <label className="mb-2 block px-1 text-[14px] font-bold text-[#172B3D]">Set Password <span className="text-rose-500">*</span></label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-[#BFE5DF] bg-[#FCFEFE] shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-[#078F85] focus-within:ring-2 focus-within:ring-[#078F85]/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-[#DDF7F2] text-[#07877E]"><Lock className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <input
                          type={showPassword ? 'text' : 'password'}
                          required
                          value={password}
                          onFocus={() => setIsPasswordHintOpen(!isPasswordValid)}
                          onBlur={() => setIsPasswordHintOpen(false)}
                          onChange={(e) => {
                            const nextPassword = e.target.value;
                            setPassword(nextPassword);
                            const valid = nextPassword.length >= 8 &&
                              (/[^\w\s]/.test(nextPassword) || /_/.test(nextPassword));
                              /[a-z]/.test(nextPassword) &&
                              /[0-9]/.test(nextPassword) &&
                              /[!@#$%^&*()_+\\-=\\[\\]{};':"\\\\|,.<>\\/?`~]/.test(nextPassword);
                            setIsPasswordHintOpen(!valid);
                          }}
                          placeholder="Create a Password"
                          className={`w-full bg-transparent pr-2 text-[16px] font-semibold text-[#172B3D] outline-none placeholder:font-normal placeholder:text-slate-500 ${isPasswordHintOpen ? 'caret-[#07877E]' : ''}`}
                        />
                      </div>
                      <button type="button" onClick={() => setShowPassword(!showPassword)} className="mr-5 text-slate-500 hover:text-[#07877E]" title={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff className="h-6 w-6" /> : <Eye className="h-6 w-6" />}</button>
                    </div>
                    {isPasswordHintOpen && !isPasswordValid && (
                      <div
                        id="seller-password-requirements"
                        role="status"
                        className="absolute left-[82px] top-[calc(100%-2px)] z-30 w-[min(340px,calc(100vw-150px))] rounded-[15px] border-2 border-[#66C9BF] bg-white p-3.5 shadow-[0_8px_24px_rgba(0,128,128,0.18)] sm:w-[340px]"
                      >
                        <p className="mb-2 text-[13px] font-bold text-[#08766E]">Password must include:</p>
                        <div className="space-y-1 text-[12px] leading-[1.35] text-[#17213B]">
                          {[
                            { valid: hasMinLength, label: 'At least 8 characters' },
                            { valid: hasUppercase, label: '1 uppercase letter (A-Z)' },
                            { valid: hasLowercase, label: '1 lowercase letter (a-z)' },
                            { valid: hasNumber, label: '1 number (0-9)' },
                            { valid: hasSpecialChar, label: '1 special character (@, #, $, %, etc.)' },
                          ].map((rule) => (
                            <div key={rule.label} className="flex items-center gap-2">
                              <span className={`flex h-[15px] w-[15px] shrink-0 items-center justify-center rounded-full text-[10px] font-bold text-white ${rule.valid ? 'bg-[#14B981]' : 'bg-[#E45B68]'}`}>
                                {rule.valid ? '✓' : '✕'}
                              </span>
                              <span>{rule.label}</span>
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* CONFIRM PASSWORD */}
                  <div>
                    <label className="mb-2 block px-1 text-[14px] font-bold text-[#172B3D]">Confirm Password <span className="text-rose-500">*</span></label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-[#BFE5DF] bg-[#FCFEFE] shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-[#078F85] focus-within:ring-2 focus-within:ring-[#078F85]/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-[#DDF7F2] text-[#07877E]"><Lock className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <input type={showConfirmPassword ? 'text' : 'password'} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm Your Password" className="w-full bg-transparent pr-2 text-[16px] font-semibold text-[#172B3D] outline-none placeholder:font-normal placeholder:text-slate-500" />
                      </div>
                      <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="mr-5 text-slate-500 hover:text-[#07877E]" title={showConfirmPassword ? 'Hide password' : 'Show password'}>{showConfirmPassword ? <EyeOff className="h-6 w-6" /> : <Eye className="h-6 w-6" />}</button>
                    </div>
                  </div>

                  <p className="px-2 text-[11px] leading-5 text-slate-500">Use at least 8 characters with uppercase, lowercase, number and special character.</p>

                  <button type="submit" disabled={isSubmitting || !isPasswordValid} className="flex min-h-[70px] w-full items-center justify-center gap-4 rounded-full bg-gradient-to-r from-[#08A99B] to-[#00756E] px-6 text-[20px] font-extrabold text-white shadow-[0_12px_24px_rgba(0,128,128,0.22)] transition hover:-translate-y-0.5 hover:shadow-[0_16px_30px_rgba(0,128,128,0.28)] disabled:cursor-not-allowed disabled:opacity-50">
                    {isSubmitting ? 'Verifying & Registering...' : <><ShieldCheck className="h-7 w-7" /> Verify & Register <ArrowRight className="h-7 w-7" /></>}
                  </button>
                </form>
              )}

              <div className="mt-7 flex items-center justify-center gap-3 border-t border-[#DCEFEB] pt-5 text-center text-[13px] text-slate-500">
                <ShieldCheck className="h-6 w-6 shrink-0 text-[#078F85]" />
                <span>Your information is secure with us</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
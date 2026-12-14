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
      {/* Reference-style aqua curves and dotted details */}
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
            const isRetailer = cat.key === 'Retailer';
            const isWholesaler = cat.key === 'Wholesaler';
            return (
              <button
                key={cat.key}
                type="button"
                onClick={() => handleGetStarted(cat.key)}
                aria-label={`Continue as ${cat.title}`}
                className="group relative isolate aspect-[1.15/1] min-h-[340px] w-full overflow-hidden rounded-[30px] border-2 border-[#D5F2ED] bg-white text-left shadow-[0_12px_28px_rgba(0,130,120,0.13)] transition-all duration-200 hover:-translate-y-1 hover:border-[#9BE2D9] hover:shadow-[0_18px_34px_rgba(0,130,120,0.2)] focus:outline-none focus-visible:ring-4 focus-visible:ring-[#008F85]/25 sm:min-h-[360px]"
              >
                <div className="absolute inset-0 bg-gradient-to-br from-white via-[#F0FCFA] to-[#DDF8F4]" />
                <div className="absolute -right-12 top-5 h-[82%] w-[72%] rounded-[50%] border-[22px] border-[#D5F7F2]/80" />
                <div className="absolute -bottom-20 -left-8 h-44 w-[120%] rotate-[-8deg] rounded-[50%] bg-gradient-to-r from-[#5ED8CB] via-[#0CAFA2] to-[#00877D]" />
                <div className="absolute -bottom-24 -left-12 h-40 w-[120%] rotate-[-8deg] rounded-[50%] border-t-[15px] border-[#B9F1E9]/90" />

                <div className="absolute left-5 top-5 z-20 flex h-[100px] w-[100px] items-center justify-center rounded-full border-[7px] border-[#C9F4EE] bg-gradient-to-br from-[#20D2C0] to-[#00877D] text-white shadow-[0_7px_18px_rgba(0,130,120,0.25)] sm:left-6 sm:top-6 sm:h-[112px] sm:w-[112px]">
                  <IconComp className="h-11 w-11 sm:h-12 sm:w-12" strokeWidth={2.1} />
                </div>

                <svg viewBox="0 0 492 340" preserveAspectRatio="xMidYMid meet" className="absolute inset-x-0 top-0 z-10 h-[82%] w-full" aria-hidden="true">
                  <defs>
                    <linearGradient id={`seller-blue-${cat.key}`} x1="0" y1="0" x2="1" y2="1">
                      <stop offset="0%" stopColor="#B9F5EE" />
                      <stop offset="100%" stopColor="#42CFC2" />
                    </linearGradient>
                    <linearGradient id={`seller-box-${cat.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#FFE1B9" />
                      <stop offset="100%" stopColor="#D99A56" />
                    </linearGradient>
                    <linearGradient id={`seller-sea-${cat.key}`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#4BD5CF" />
                      <stop offset="100%" stopColor="#087F88" />
                    </linearGradient>
                  </defs>

                  {isRetailer ? (
                    <g strokeLinecap="round" strokeLinejoin="round">
                      <path d="M150 115 L407 115 L374 238 Q370 251 355 251 L192 251 Q177 251 172 237 Z" fill="#D7F6F1" opacity=".65" />
                      <path d="M164 121 L398 121 L371 226 Q368 240 353 240 L193 240 Q180 240 176 227 Z" fill="none" stroke="#7B9696" strokeWidth="5" />
                      <path d="M169 135 L389 135 M174 158 L383 158 M180 182 L377 182 M186 205 L371 205" stroke="#8EA6A5" strokeWidth="3" />
                      <path d="M205 126 L196 231 M238 126 L235 239 M274 126 L274 241 M310 126 L314 241 M346 126 L351 237" stroke="#9AAEAD" strokeWidth="2.5" />
                      <path d="M174 229 L149 258 L147 272 L359 272 L371 251" fill="none" stroke="#718B8B" strokeWidth="6" />
                      <path d="M196 269 L188 295 M348 267 L358 294" stroke="#647F80" strokeWidth="6" />
                      <circle cx="188" cy="302" r="15" fill="#344F53" /><circle cx="188" cy="302" r="6" fill="#C7E4E1" />
                      <circle cx="359" cy="302" r="15" fill="#344F53" /><circle cx="359" cy="302" r="6" fill="#C7E4E1" />
                      <path d="M226 119 Q221 80 252 72 Q280 68 291 107 L292 120" fill="none" stroke="#078F87" strokeWidth="7" />
                      <path d="M245 119 L246 92 Q251 80 266 83 L317 91 Q331 96 332 111 L328 146 L238 142 Z" fill="#12BDB1" stroke="#087F78" strokeWidth="4" />
                      <path d="M266 91 L274 73 Q286 60 299 70 L316 90" fill="none" stroke="#078F87" strokeWidth="5" />
                      <path d="M182 133 L179 101 Q181 88 194 88 L230 91 Q242 94 242 108 L240 145 Z" fill="#16AFA6" stroke="#087F78" strokeWidth="4" />
                      <path d="M191 92 L199 78 Q212 69 224 82 L230 94" fill="none" stroke="#087F78" strokeWidth="5" />
                      <path d="M151 118 L162 109 L171 121" fill="none" stroke="#6C8B8A" strokeWidth="5" />
                    </g>
                  ) : isWholesaler ? (
                    <g strokeLinejoin="round">
                      <path d="M220 74 L365 22 L445 77 L445 230 L220 230 Z" fill="#168EAB" stroke="#08758D" strokeWidth="5" />
                      <path d="M220 74 L365 22 L365 230 L220 230 Z" fill="#39B7CF" />
                      <path d="M365 22 L445 77 L445 230 L365 230 Z" fill="#087D9B" />
                      <path d="M245 90 L345 54 L345 210 L245 210 Z" fill="#D7F5F2" opacity=".35" />
                      <path d="M375 105 L427 105 L427 230 L375 230 Z" fill="#063E5B" />
                      <path d="M386 117 L417 117 L417 225 L386 225 Z" fill="#D7E7E6" />
                      <path d="M235 83 L235 215 M255 76 L255 215 M275 68 L275 215 M295 61 L295 215 M315 54 L315 215 M335 46 L335 215" stroke="#8ADDE2" strokeWidth="3" opacity=".65" />
                      <g fill={`url(#seller-box-${cat.key})`} stroke="#C68B4E" strokeWidth="2">
                        <path d="M92 179 L150 179 L150 229 L92 229 Z" /><path d="M150 179 L167 168 L167 218 L150 229 Z" /><path d="M92 179 L109 168 L167 168 L150 179 Z" />
                        <path d="M151 164 L214 164 L214 220 L151 220 Z" /><path d="M214 164 L232 151 L232 207 L214 220 Z" /><path d="M151 164 L169 151 L232 151 L214 164 Z" />
                        <path d="M217 178 L279 178 L279 229 L217 229 Z" /><path d="M279 178 L296 166 L296 217 L279 229 Z" /><path d="M217 178 L234 166 L296 166 L279 178 Z" />
                        <path d="M115 117 L174 117 L174 166 L115 166 Z" /><path d="M174 117 L190 106 L190 155 L174 166 Z" /><path d="M115 117 L131 106 L190 106 L174 117 Z" />
                        <path d="M178 126 L238 126 L238 166 L178 166 Z" /><path d="M238 126 L253 115 L253 155 L238 166 Z" /><path d="M178 126 L193 115 L253 115 L238 126 Z" />
                      </g>
                      <path d="M76 232 L302 232 L334 250 L105 250 Z" fill="#B8793E" stroke="#87552E" strokeWidth="4" />
                      <path d="M94 251 L316 251 L316 261 L94 261 Z" fill="#D9A15E" />
                    </g>
                  ) : (
                    <g strokeLinejoin="round">
                      <circle cx="302" cy="140" r="112" fill="url(#seller-blue-${cat.key})" stroke="#B6F0E9" strokeWidth="8" />
                      <path d="M255 36 Q220 72 236 112 Q252 137 238 168 Q228 198 266 236 Q284 248 297 246 Q277 211 292 186 Q310 156 286 129 Q268 108 286 81 Q297 56 280 32 Z" fill="#E9FFFC" opacity=".9" />
                      <path d="M322 34 Q346 63 333 88 Q323 108 343 124 Q365 143 347 170 Q331 191 351 218 Q365 229 377 215 Q398 186 381 158 Q364 132 390 111 Q409 91 387 67 Q366 44 322 34 Z" fill="#E9FFFC" opacity=".9" />
                      <path d="M198 151 Q232 128 261 147 Q279 160 268 179 Q247 198 216 184 Z" fill="#E9FFFC" opacity=".9" />
                      <path d="M181 204 Q249 225 315 217 Q382 209 424 187" fill="none" stroke="#E6FFFC" strokeWidth="4" opacity=".7" />
                      <path d="M93 229 L392 229 L365 271 L119 271 Z" fill="#0A4058" stroke="#063348" strokeWidth="4" />
                      <path d="M108 228 L154 228 L154 190 L181 190 L181 228 L228 228 L228 185 L251 185 L251 228 L302 228 L302 194 L328 194 L328 228 L382 228" fill="#D64F46" stroke="#0A4058" strokeWidth="3" />
                      <path d="M93 229 L119 271 L365 271 L392 229" fill="#0A4058" opacity=".5" />
                      <path d="M130 272 Q242 296 361 272" fill="none" stroke="url(#seller-sea-${cat.key})" strokeWidth="13" />
                      <path d="M245 49 L337 22 L369 29 L282 57 Z" fill="#F9FFFF" stroke="#6C9CA5" strokeWidth="3" />
                      <path d="M284 44 L298 12 L310 10 L310 38 Z" fill="#F9FFFF" stroke="#6C9CA5" strokeWidth="2" />
                      <path d="M309 36 L335 3 L345 7 L329 43 Z" fill="#D6F8F5" stroke="#6C9CA5" strokeWidth="2" />
                      <path d="M260 43 L245 24 L255 20 L280 38" fill="#D6F8F5" stroke="#6C9CA5" strokeWidth="2" />
                    </g>
                  )}
                </svg>

                <div className="absolute inset-x-0 bottom-0 z-20 flex h-[29%] items-end justify-between gap-3 bg-gradient-to-t from-[#00877D] via-[#079F94]/95 to-transparent px-7 pb-7 pt-12 sm:px-8 sm:pb-8">
                  <span className="font-display text-[31px] font-extrabold leading-none tracking-tight text-white drop-shadow-sm sm:text-[37px]">
                    {cat.title}
                  </span>
                  <span className="mb-[-1px] flex h-[58px] w-[58px] shrink-0 items-center justify-center rounded-full bg-white text-[#078F85] shadow-[0_4px_12px_rgba(0,65,60,0.16)] transition-transform duration-200 group-hover:translate-x-1 sm:h-[64px] sm:w-[64px]">
                    <ArrowRight className="h-8 w-8" strokeWidth={3} />
                  </span>
                </div>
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

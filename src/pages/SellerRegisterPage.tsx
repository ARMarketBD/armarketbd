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
  X,
  ChevronDown
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { OtpInputBoxes } from '../components/OtpInputBoxes';
import sellerWelcomeImage from '../assets/images/seller_welcome_3d_1793354534831.jpg';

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
    <div className="min-h-screen bg-[#f1fbf9] px-3 py-6 font-sans sm:px-5 sm:py-8">
      <div className="mx-auto max-w-[1120px]">
        {/* Navigation */}
        <div className="mb-5 flex items-center justify-between gap-3 text-xs font-medium text-slate-500">
          <div className="flex min-w-0 items-center gap-2">
            <button onClick={() => onNavigatePage('home', '/')} className="shrink-0 transition-colors hover:text-[#008080]">Home</button>
            <span>/</span>
            <button onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')} className="shrink-0 transition-colors hover:text-[#008080]">Become a Seller</button>
            <span>/</span>
            <span className="truncate font-semibold text-[#008080]">{currentCategory.key} Registration</span>
          </div>
          <button
            onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
            className="flex shrink-0 items-center gap-1.5 rounded-full border border-[#cce8e3] bg-white px-3.5 py-2 text-[11px] font-bold text-slate-600 shadow-sm transition-all hover:border-[#008080] hover:text-[#008080]"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            Change Category
          </button>
        </div>

        {/* Registration card: promotional panel is desktop/tablet only */}
        <div className="grid overflow-hidden rounded-[30px] border border-[#d7eeea] bg-white shadow-[0_18px_55px_rgba(0,128,128,0.12)] md:grid-cols-[0.92fr_1.08fr]">
          <aside className="relative hidden min-h-[850px] flex-col overflow-hidden bg-gradient-to-br from-[#e9fbf7] via-[#e3f8f4] to-[#c9eee8] p-9 md:flex lg:p-11">
            <div className="pointer-events-none absolute -left-24 -top-24 h-72 w-72 rounded-full border-[30px] border-[#9de0d5]/35" />
            <div className="pointer-events-none absolute right-[-90px] top-28 h-64 w-64 rounded-full bg-white/35 blur-3xl" />
            <div className="relative z-10 flex items-center gap-3">
              <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-[#0c9b91] to-[#006d68] text-white shadow-lg shadow-teal-900/15">
                <ShoppingBag className="h-7 w-7" />
              </div>
              <div>
                <div className="text-[21px] font-extrabold tracking-tight text-[#08766f]">AR Market BD</div>
                <div className="text-[11px] font-semibold tracking-[0.22em] text-[#438b84]">BUY · SELL · GROW</div>
              </div>
            </div>

            <div className="relative z-10 mt-16">
              <div className="mb-1 text-[42px] font-extrabold leading-[1.04] tracking-tight text-[#102638] lg:text-[48px]">
                Become a
                <span className="block text-[64px] leading-[1.05] text-[#07998e] lg:text-[76px]">Seller</span>
              </div>
              <div className="mb-5 ml-1 h-1.5 w-3/4 -rotate-2 rounded-full bg-gradient-to-r from-[#0b9c91] to-transparent" />
              <p className="max-w-[310px] text-lg leading-7 text-slate-600">
                Grow your business with<br />AR Market BD
              </p>
              <div className="mt-6 space-y-3 text-[15px] font-medium text-slate-700">
                {['Reach More Customers', 'Grow Your Brand', 'Sell with Confidence'].map((item) => (
                  <div key={item} className="flex items-center gap-3">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-[#07998e] text-white shadow-sm">
                      <Check className="h-4 w-4" />
                    </span>
                    {item}
                  </div>
                ))}
              </div>
            </div>

            <div className="relative z-10 mt-auto flex min-h-[300px] items-end">
              <div className="absolute inset-x-0 bottom-0 h-40 rounded-[45%] bg-gradient-to-t from-[#8ddbd0]/70 to-transparent" />
              <img
                src={sellerWelcomeImage}
                alt="AR Market BD seller growth illustration"
                className="relative z-10 mx-auto max-h-[390px] w-full rounded-2xl object-contain object-bottom drop-shadow-[0_18px_18px_rgba(0,100,90,0.12)]"
              />
            </div>
            <div className="absolute bottom-0 left-0 h-2 w-full bg-gradient-to-r from-[#0ba99b] via-[#6ed4c6] to-[#008080]" />
          </aside>

          <main className="min-w-0 bg-white px-5 py-8 sm:px-8 sm:py-10 lg:px-12">
            <div className="mx-auto max-w-[510px]">
              <div className="mb-7 text-center">
                <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-[#e4f8f4] text-[#07877f] shadow-[0_8px_24px_rgba(0,128,128,0.10)] ring-8 ring-[#f4fcfa]">
                  <Store className="h-8 w-8" />
                </div>
                <h1 className="text-[27px] font-extrabold tracking-tight text-[#142638] sm:text-[30px]">Seller Registration</h1>
                <p className="mt-1 text-sm text-slate-500">Fill in the details to start selling on AR Market BD</p>
                <div className="mx-auto mt-2 h-px w-4/5 bg-gradient-to-r from-transparent via-[#c8e9e3] to-transparent" />
              </div>

              {errorMessage && (
                <div className="mb-5 flex items-center gap-2.5 rounded-2xl border border-rose-200 bg-rose-50 p-3.5 text-xs font-semibold text-rose-800">
                  <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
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
                <form onSubmit={handleRegisterSubmit} className="space-y-3.5">
                  {/* Business type stays locked to the category selected on the previous page. */}
                  <div className="relative flex min-h-[72px] items-center rounded-[23px] border border-[#b9e2dc] bg-white shadow-[inset_0_1px_2px_rgba(0,128,128,0.04)] transition-colors focus-within:border-[#07998e]">
                    <div className="ml-2.5 flex h-14 w-16 shrink-0 items-center justify-center rounded-[18px] bg-[#dff7f2] text-[#07877f]">
                      <ShoppingBag className="h-7 w-7" />
                    </div>
                    <div className="min-w-0 flex-1 px-4 py-2">
                      <label className="block text-[13px] font-extrabold text-[#142638]">BUSINESS TYPE <span className="text-rose-500">*</span></label>
                      <div className="mt-1 truncate text-sm text-slate-500">{currentCategory.key} · {currentCategory.badge}</div>
                    </div>
                    <ChevronDown className="mr-5 h-5 w-5 shrink-0 text-slate-500" />
                  </div>

                  {/* Store / Company Name */}
                  <div className="flex min-h-[72px] items-center rounded-[23px] border border-[#c5e6e1] bg-white shadow-[inset_0_1px_2px_rgba(0,128,128,0.04)] transition-colors focus-within:border-[#07998e]">
                    <div className="ml-2.5 flex h-14 w-16 shrink-0 items-center justify-center rounded-[18px] bg-[#e1f8f4] text-[#07877f]"><Store className="h-7 w-7" /></div>
                    <div className="min-w-0 flex-1 px-4 py-2">
                      <label className="block text-[13px] font-extrabold text-[#142638]">Store / Company Name <span className="text-rose-500">*</span></label>
                      <input type="text" required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Enter Store or Company Name" className="mt-1 w-full border-0 bg-transparent p-0 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:ring-0" />
                    </div>
                  </div>

                  {/* Owner Full Name */}
                  <div className="flex min-h-[72px] items-center rounded-[23px] border border-[#c5e6e1] bg-white shadow-[inset_0_1px_2px_rgba(0,128,128,0.04)] transition-colors focus-within:border-[#07998e]">
                    <div className="ml-2.5 flex h-14 w-16 shrink-0 items-center justify-center rounded-[18px] bg-[#e1f8f4] text-[#07877f]"><User className="h-7 w-7" /></div>
                    <div className="min-w-0 flex-1 px-4 py-2">
                      <label className="block text-[13px] font-extrabold text-[#142638]">Owner Full Name <span className="text-rose-500">*</span></label>
                      <input type="text" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Enter Your Full Name" className="mt-1 w-full border-0 bg-transparent p-0 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:ring-0" />
                    </div>
                  </div>

                  {/* Email Address */}
                  <div className="flex min-h-[72px] items-center rounded-[23px] border border-[#c5e6e1] bg-white shadow-[inset_0_1px_2px_rgba(0,128,128,0.04)] transition-colors focus-within:border-[#07998e]">
                    <div className="ml-2.5 flex h-14 w-16 shrink-0 items-center justify-center rounded-[18px] bg-[#e1f8f4] text-[#07877f]"><Mail className="h-7 w-7" /></div>
                    <div className="min-w-0 flex-1 px-4 py-2">
                      <label className="block text-[13px] font-extrabold text-[#142638]">Email Address <span className="text-rose-500">*</span></label>
                      <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter Your Email Address" className="mt-1 w-full border-0 bg-transparent p-0 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:ring-0" />
                    </div>
                  </div>

                  {/* Mobile Number */}
                  <div className="flex min-h-[72px] items-center rounded-[23px] border border-[#c5e6e1] bg-white shadow-[inset_0_1px_2px_rgba(0,128,128,0.04)] transition-colors focus-within:border-[#07998e]">
                    <div className="ml-2.5 flex h-14 w-16 shrink-0 items-center justify-center rounded-[18px] bg-[#e1f8f4] text-[#07877f]"><Phone className="h-7 w-7" /></div>
                    <div className="min-w-0 flex-1 px-4 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <label className="block text-[13px] font-extrabold text-[#142638]">Mobile Number <span className="text-rose-500">*</span></label>
                        <span className="text-[10px] font-semibold text-slate-400">{phoneDigits.length}/10</span>
                      </div>
                      <div className="mt-1 flex items-center gap-2">
                        <span className="shrink-0 rounded-md bg-[#e8f8f5] px-2 py-0.5 text-xs font-bold text-[#07877f]">+880</span>
                        <input type="tel" required maxLength={10} value={phoneDigits} onChange={handlePhoneChange} placeholder="Enter Your Mobile Number" className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:ring-0" />
                      </div>
                    </div>
                  </div>

                  {/* Password */}
                  <div className="flex min-h-[72px] items-center rounded-[23px] border border-[#c5e6e1] bg-white shadow-[inset_0_1px_2px_rgba(0,128,128,0.04)] transition-colors focus-within:border-[#07998e]">
                    <div className="ml-2.5 flex h-14 w-16 shrink-0 items-center justify-center rounded-[18px] bg-[#e1f8f4] text-[#07877f]"><Lock className="h-7 w-7" /></div>
                    <div className="min-w-0 flex-1 px-4 py-2">
                      <label className="block text-[13px] font-extrabold text-[#142638]">Set Password <span className="text-rose-500">*</span></label>
                      <div className="mt-1 flex items-center gap-2">
                        <input type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a Password" className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:ring-0" />
                        <button type="button" onClick={() => setShowPassword(!showPassword)} className="shrink-0 text-slate-500 transition-colors hover:text-[#07877f]" title={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
                      </div>
                    </div>
                  </div>

                  {/* Confirm Password */}
                  <div className="flex min-h-[72px] items-center rounded-[23px] border border-[#c5e6e1] bg-white shadow-[inset_0_1px_2px_rgba(0,128,128,0.04)] transition-colors focus-within:border-[#07998e]">
                    <div className="ml-2.5 flex h-14 w-16 shrink-0 items-center justify-center rounded-[18px] bg-[#e1f8f4] text-[#07877f]"><Lock className="h-7 w-7" /></div>
                    <div className="min-w-0 flex-1 px-4 py-2">
                      <label className="block text-[13px] font-extrabold text-[#142638]">Confirm Password <span className="text-rose-500">*</span></label>
                      <div className="mt-1 flex items-center gap-2">
                        <input type={showConfirmPassword ? 'text' : 'password'} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm Your Password" className="min-w-0 flex-1 border-0 bg-transparent p-0 text-sm text-slate-700 outline-none placeholder:text-slate-400 focus:ring-0" />
                        <button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} className="shrink-0 text-slate-500 transition-colors hover:text-[#07877f]" title={showConfirmPassword ? 'Hide password' : 'Show password'}>{showConfirmPassword ? <EyeOff className="h-5 w-5" /> : <Eye className="h-5 w-5" />}</button>
                      </div>
                    </div>
                  </div>

                  <p className="px-1 text-[10px] leading-4 text-slate-500">Password must contain at least 8 characters, uppercase and lowercase letters, a number, and a special character.</p>

                  <button type="submit" disabled={isSubmitting || !isPasswordValid} className="flex w-full items-center justify-center gap-3 rounded-full bg-gradient-to-r from-[#08a99b] to-[#007c75] px-6 py-4 text-base font-extrabold text-white shadow-[0_10px_22px_rgba(0,128,128,0.22)] transition-all hover:brightness-105 disabled:cursor-not-allowed disabled:opacity-50">
                    {isSubmitting ? <span>Verifying & Registering Account...</span> : <><ShieldCheck className="h-6 w-6" /><span>Verify & Register</span><ArrowRight className="h-5 w-5" /></>}
                  </button>

                  <div className="flex items-center gap-3 py-1 text-xs text-slate-400"><span className="h-px flex-1 bg-slate-200" /><span>or</span><span className="h-px flex-1 bg-slate-200" /></div>
                  <div className="flex items-center justify-center gap-2 pb-1 text-xs text-slate-500">
                    <ShieldCheck className="h-5 w-5 text-[#07877f]" />
                    <span>Your information is secure with us</span>
                  </div>
                </form>
              )}
            </div>
          </main>
        </div>
      </div>
    </div>
  );
};

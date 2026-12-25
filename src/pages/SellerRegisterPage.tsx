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
import { Button } from '../components/ui/button';
import { Input } from '../components/ui/input';
import { Label } from '../components/ui/label';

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
    <div className="relative min-h-[calc(100vh-70px)] overflow-hidden bg-muted/40 px-3 py-6 font-sans sm:px-5 sm:py-8 lg:px-8">
      <div className="pointer-events-none absolute -left-36 -top-36 h-[520px] w-[520px] rounded-full bg-primary/14 opacity-80 blur-3xl" />
      <div className="pointer-events-none absolute -bottom-44 -right-32 h-[600px] w-[600px] rounded-full bg-primary/22 opacity-70 blur-3xl" />

      <div className="relative mx-auto w-full max-w-[1120px]">
        <div className="mb-4 flex items-center justify-between gap-3 px-2 text-xs text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2">
            <Button onClick={() => onNavigatePage('home', '/')} variant="ghost" size="sm">Home</Button>
            <span>/</span>
            <Button onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')} variant="link" size="sm">Become a Seller</Button>
            <span>/</span>
            <span>{currentCategory.key} Registration</span>
          </div>
          <Button
            onClick={() => onNavigatePage('become-a-seller', '/become-a-seller')}
            variant="outline" size="lg"
          >
            <ArrowLeft data-icon="inline-start" /> Change Category
          </Button>
        </div>

        <div className="grid w-full overflow-hidden rounded-[30px] border border-primary/30 bg-card shadow-[0_24px_70px_rgba(0,105,96,0.13)] lg:min-h-[1020px] lg:grid-cols-[0.48fr_0.52fr]">
          {/* LEFT: AR MARKET BD BRAND PANEL */}
          <section className="relative isolate flex min-h-[650px] flex-col overflow-hidden bg-gradient-to-br from-muted via-muted to-primary/15 px-7 py-9 sm:px-10 sm:py-11 lg:min-h-full lg:px-12 lg:py-12">
            <div className="pointer-events-none absolute -left-28 -top-28 h-[430px] w-[430px] rounded-full border-[48px] border-primary/30" />
            <div className="pointer-events-none absolute -right-28 top-28 h-[360px] w-[360px] rounded-full bg-card/65 blur-2xl" />
            <div className="pointer-events-none absolute bottom-0 left-0 h-[42%] w-full bg-gradient-to-t from-primary/8 to-transparent" />
            <div className="relative z-10 flex items-center gap-4">
              <div className="flex h-[58px] w-[58px] items-center justify-center rounded-[18px] bg-gradient-to-br from-brand-accent to-brand text-brand-foreground shadow-[0_10px_24px_rgba(0,128,128,0.22)]">
                <svg viewBox="0 0 48 48" className="h-9 w-9" fill="none" aria-hidden="true">
                  <path d="M13 17.5h22l2.8 24H10.2l2.8-24Z" fill="white" fillOpacity=".16" stroke="white" strokeWidth="2.6" strokeLinejoin="round"/>
                  <path d="M17 19v-5.2a7 7 0 0 1 14 0V19" stroke="white" strokeWidth="3" strokeLinecap="round"/>
                  <path d="M18 25.5c1.6 2.3 3.6 3.5 6 3.5s4.4-1.2 6-3.5" stroke="white" strokeWidth="2.2" strokeLinecap="round"/>
                  <path d="m14 18 20 0" stroke="white" strokeWidth="1.4" strokeLinecap="round" opacity=".75"/>
                </svg>
              </div>
              <div>
                <div className="text-[27px] font-bold leading-tight tracking-tight text-primary sm:text-[30px]">AR Market BD</div>
                <div className="mt-1 text-sm font-semibold tracking-[0.16em] text-primary">Buy · Sell · Grow</div>
              </div>
            </div>

            <div className="relative z-10 mt-16 max-w-[440px] sm:mt-20 lg:mt-24">
              <h1 className="font-display text-[54px] font-bold leading-[0.98] tracking-[-0.045em] text-foreground sm:text-[64px] lg:text-[70px]">
                Become a
                <span className="mt-1 block text-[76px] leading-[0.98] text-primary sm:text-[88px] lg:text-[100px]">Seller</span>
              </h1>
              <div className="ml-2 mt-3 h-[5px] w-[78%] -rotate-[4deg] rounded-full bg-gradient-to-r from-brand-accent to-transparent" />
              <p className="mt-8 max-w-[390px] text-[22px] leading-[1.55] text-muted-foreground sm:text-[25px]">
                Grow your business with<br />AR Market BD
              </p>
              <div className="mt-7 space-y-4 text-[18px] font-medium text-foreground sm:text-[20px]">
                {['Reach More Customers', 'Grow Your Brand', 'Sell with Confidence'].map((item) => (
                  <div key={item} className="flex items-center gap-4">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-primary text-primary-foreground shadow-sm">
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
            <div className="pointer-events-none absolute bottom-0 left-0 h-3 w-full bg-gradient-to-r from-primary via-primary to-primary/15" />
          </section>

          {/* RIGHT: REGISTRATION FORM */}
          <section className="relative flex items-center bg-card px-5 py-10 sm:px-9 sm:py-12 lg:px-12 lg:py-14">
            <div className="mx-auto w-full max-w-[490px]">
              <div className="mb-8 text-center sm:mb-9">
                <div className="mx-auto mb-4 flex h-[92px] w-[92px] items-center justify-center rounded-full border-[7px] border-border bg-primary/22 text-primary shadow-[0_8px_22px_rgba(0,128,128,0.10)]">
                  <svg viewBox="0 0 64 64" className="h-14 w-14" fill="none" aria-hidden="true">
                    <path d="M13 27h38v26H13V27Z" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round"/>
                    <path d="M9 25 14 12h36l5 13" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round"/>
                    <path d="M9 25c0 5 8 7 11 1 3 6 10 6 12 0 3 6 10 6 12 0 3 6 11 4 11-1" stroke="currentColor" strokeWidth="3.2" strokeLinejoin="round"/>
                    <path d="M25 53V38h14v15M18 34h5m18 0h5" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round"/>
                    <path d="M17 12V8h30v4" stroke="currentColor" strokeWidth="3" strokeLinecap="round"/>
                  </svg>
                </div>
                <h2 className="font-display text-[32px] font-bold leading-tight tracking-tight text-foreground sm:text-[36px]">Seller Registration</h2>
                <p className="mt-2 text-base text-muted-foreground sm:text-[17px]">Fill in the details to start selling on AR Market BD</p>
                <div className="mx-auto mt-3 h-[2px] w-[82%] bg-gradient-to-r from-transparent via-primary/15 to-transparent" />
              </div>

              {errorMessage && (
                <div className="mb-4 flex items-center gap-3 rounded-2xl border border-destructive/30 bg-destructive/8 p-4 text-sm font-semibold text-destructive">
                  <AlertCircle className="h-5 w-5 shrink-0 text-destructive" />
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
                      className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-primary/30 bg-muted/40 shadow-[0_2px_7px_rgba(0,90,80,0.04)]"
                    >
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-primary/14 text-primary">
                        <Building2 className="h-9 w-9" />
                      </div>
                      <div className="min-w-0 flex-1 px-5">
                        <div className="text-sm font-bold text-foreground">
                          BUSINESS TYPE <span className="text-destructive">*</span>
                        </div>
                        <div className="mt-1 text-base font-semibold text-foreground">
                          {currentCategory.key}
                        </div>
                      </div>
                      <Lock className="mr-5 h-5 w-5 shrink-0 text-primary" aria-label="Locked" />
                    </div>
                    <p className="mt-2 px-2 text-xs text-muted-foreground">
                      Business type is locked based on your selection on the Become a Seller page.
                    </p>
                  </div>

                  {/* STORE NAME */}
                  <div>
                    <Label htmlFor="seller-register-store-company-name" className="mb-2 block px-1 text-sm font-bold text-foreground">Store / Company Name <span className="text-destructive">*</span></Label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-primary/30 bg-muted/40 shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-primary/14 text-primary"><Store className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <Input id="seller-register-store-company-name" type="text" required value={storeName} onChange={(e) => setStoreName(e.target.value)} placeholder="Enter Store or Company Name" className="h-auto border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent w-full bg-transparent text-base font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  {/* OWNER NAME */}
                  <div>
                    <Label htmlFor="seller-register-owner-full-name" className="mb-2 block px-1 text-sm font-bold text-foreground">Owner Full Name <span className="text-destructive">*</span></Label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-primary/30 bg-muted/40 shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-primary/14 text-primary"><User className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <Input id="seller-register-owner-full-name" type="text" required value={ownerName} onChange={(e) => setOwnerName(e.target.value)} placeholder="Enter Your Full Name" className="h-auto border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent w-full bg-transparent text-base font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  {/* EMAIL */}
                  <div>
                    <Label htmlFor="seller-register-email-address" className="mb-2 block px-1 text-sm font-bold text-foreground">Email Address <span className="text-destructive">*</span></Label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-primary/30 bg-muted/40 shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-primary/14 text-primary"><Mail className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <Input id="seller-register-email-address" type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="Enter Your Email Address" className="h-auto border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent w-full bg-transparent text-base font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground" />
                      </div>
                    </div>
                  </div>

                  {/* MOBILE */}
                  <div>
                    <div className="mb-2 flex items-center justify-between px-1">
                      <Label htmlFor="seller-register-mobile-number" className="text-sm font-bold text-foreground">Mobile Number <span className="text-destructive">*</span></Label>
                      <span className="text-2xs font-semibold text-muted-foreground">{phoneDigits.length}/10 Digits</span>
                    </div>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-primary/30 bg-muted/40 shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-primary/14 text-primary"><Phone className="h-9 w-9" /></div>
                      <div className="flex min-w-0 flex-1 items-center gap-3 px-5">
                        <span className="rounded-lg bg-muted px-2.5 py-1.5 text-base font-bold text-primary">880</span>
                        <Input id="seller-register-mobile-number" type="tel" required maxLength={10} value={phoneDigits} onChange={handlePhoneChange} placeholder="Enter Your Mobile Number" className="h-auto border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent w-full min-w-0 bg-transparent text-base font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground" />
                      </div>
                    </div>
                    <p className="mt-1.5 px-2 text-2xs text-muted-foreground">Country code +880 is fixed. Enter the remaining 10 digits.</p>
                  </div>

                  {/* PASSWORD */}
                  <div>
                    <Label htmlFor="seller-register-set-password" className="mb-2 block px-1 text-sm font-bold text-foreground">Set Password <span className="text-destructive">*</span></Label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-primary/30 bg-muted/40 shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-primary/14 text-primary"><Lock className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <Input id="seller-register-set-password" type={showPassword ? 'text' : 'password'} required value={password} onChange={(e) => setPassword(e.target.value)} placeholder="Create a Password" className="h-auto border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent w-full bg-transparent pr-2 text-base font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground" />
                      </div>
                      <Button type="button" onClick={() => setShowPassword(!showPassword)} variant="ghost" size="icon" className="mr-5" title={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff /> : <Eye />}</Button>
                    </div>
                  </div>

                  {/* CONFIRM PASSWORD */}
                  <div>
                    <Label htmlFor="seller-register-confirm-password" className="mb-2 block px-1 text-sm font-bold text-foreground">Confirm Password <span className="text-destructive">*</span></Label>
                    <div className="flex min-h-[76px] items-center overflow-hidden rounded-[28px] border border-primary/30 bg-muted/40 shadow-[0_2px_7px_rgba(0,90,80,0.04)] transition focus-within:border-primary focus-within:ring-2 focus-within:ring-ring/10">
                      <div className="flex h-[74px] w-[82px] shrink-0 items-center justify-center rounded-[24px] bg-primary/14 text-primary"><Lock className="h-9 w-9" /></div>
                      <div className="min-w-0 flex-1 px-5">
                        <Input id="seller-register-confirm-password" type={showConfirmPassword ? 'text' : 'password'} required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} placeholder="Confirm Your Password" className="h-auto border-0 px-0 shadow-none focus-visible:ring-0 dark:bg-transparent w-full bg-transparent pr-2 text-base font-semibold text-foreground outline-none placeholder:font-normal placeholder:text-muted-foreground" />
                      </div>
                      <Button type="button" onClick={() => setShowConfirmPassword(!showConfirmPassword)} variant="ghost" size="icon" className="mr-5" title={showConfirmPassword ? 'Hide password' : 'Show password'}>{showConfirmPassword ? <EyeOff /> : <Eye />}</Button>
                    </div>
                  </div>

                  <p className="px-2 text-2xs leading-5 text-muted-foreground">Use at least 8 characters with uppercase, lowercase, number and special character.</p>

                  <Button type="submit" disabled={isSubmitting || !isPasswordValid} size="sm" className="w-full">
                    {isSubmitting ? 'Verifying & Registering...' : <><ShieldCheck className="h-7 w-7" /> Verify & Register <ArrowRight className="h-7 w-7" /></>}
                  </Button>
                </form>
              )}

              <div className="mt-7 flex items-center justify-center gap-3 border-t border-border pt-5 text-center text-sm text-muted-foreground">
                <ShieldCheck className="h-6 w-6 shrink-0 text-primary" />
                <span>Your information is secure with us</span>
              </div>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
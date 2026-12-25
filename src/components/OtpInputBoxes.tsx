import React, { useEffect, useRef, useState } from 'react';
import { AlertCircle, ArrowLeft, CheckCircle2, Clock, RefreshCw, ShieldCheck } from 'lucide-react';
import { Input } from './ui/input';
import { Button } from './ui/button';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from './ui/empty';

interface OtpInputBoxesProps {
  title?: string;
  subtitle?: string;
  phoneMasked?: string;
  expiresInMinutes?: number;
  initialCooldownSeconds?: number;
  loading?: boolean;
  resending?: boolean;
  errorMessage?: string | null;
  successMessage?: string | null;
  submitLabel?: string;
  onVerify: (otp: string) => void | Promise<void>;
  onResend: () => Promise<boolean | void>;
  onBack?: () => void;
  backLabel?: string;
}

export const OtpInputBoxes: React.FC<OtpInputBoxesProps> = ({
  title = 'Verify Your Mobile Number',
  subtitle = 'Enter the 6-digit verification code sent to your mobile number.',
  phoneMasked,
  expiresInMinutes = 15,
  initialCooldownSeconds = 60,
  loading = false,
  resending = false,
  errorMessage = null,
  successMessage = null,
  submitLabel = 'Verify Code',
  onVerify,
  onResend,
  onBack,
  backLabel = 'Change mobile number',
}) => {
  const [digits, setDigits] = useState<string[]>(['', '', '', '', '', '']);
  const [expirySecondsLeft, setExpirySecondsLeft] = useState<number>(Math.max(60, expiresInMinutes * 60));
  const [cooldownLeft, setCooldownLeft] = useState<number>(Math.max(0, initialCooldownSeconds));
  const inputRefs = useRef<Array<HTMLInputElement | null>>([]);

  useEffect(() => {
    inputRefs.current[0]?.focus();
  }, []);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setExpirySecondsLeft((prev) => (prev > 0 ? prev - 1 : 0));
      setCooldownLeft((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  const code = digits.join('');

  const handleDigitChange = (index: number, rawValue: string) => {
    const clean = rawValue.replace(/\D/g, '');
    if (!clean) {
      setDigits((prev) => {
        const next = [...prev];
        next[index] = '';
        return next;
      });
      return;
    }

    if (clean.length > 1) {
      const next = [...digits];
      for (let i = 0; i < clean.length && index + i < 6; i++) {
        next[index + i] = clean[i];
      }
      setDigits(next);
      const nextFocus = Math.min(5, index + clean.length);
      inputRefs.current[nextFocus]?.focus();
      return;
    }

    setDigits((prev) => {
      const next = [...prev];
      next[index] = clean[0];
      return next;
    });
    if (index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handleKeyDown = (index: number, e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Backspace') {
      if (digits[index]) {
        setDigits((prev) => {
          const next = [...prev];
          next[index] = '';
          return next;
        });
      } else if (index > 0) {
        setDigits((prev) => {
          const next = [...prev];
          next[index - 1] = '';
          return next;
        });
        inputRefs.current[index - 1]?.focus();
      }
    } else if (e.key === 'ArrowLeft' && index > 0) {
      inputRefs.current[index - 1]?.focus();
    } else if (e.key === 'ArrowRight' && index < 5) {
      inputRefs.current[index + 1]?.focus();
    }
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLInputElement>) => {
    e.preventDefault();
    const pasted = e.clipboardData.getData('text').replace(/\D/g, '').slice(0, 6);
    if (!pasted) return;
    const next = ['', '', '', '', '', ''];
    for (let i = 0; i < pasted.length; i++) {
      next[i] = pasted[i];
    }
    setDigits(next);
    const focusIdx = Math.min(5, pasted.length);
    inputRefs.current[focusIdx]?.focus();
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (code.length === 6 && !loading) {
      onVerify(code);
    }
  };

  const handleResendClick = async () => {
    if (cooldownLeft > 0 || resending) return;
    const ok = await onResend();
    if (ok !== false) {
      setDigits(['', '', '', '', '', '']);
      setExpirySecondsLeft(Math.max(60, expiresInMinutes * 60));
      setCooldownLeft(initialCooldownSeconds);
      inputRefs.current[0]?.focus();
    }
  };

  const formatTimer = (sec: number) => {
    const mins = Math.floor(sec / 60);
    const rem = sec % 60;
    return `${String(mins).padStart(2, '0')}:${String(rem).padStart(2, '0')}`;
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4">
      <Empty className="rounded-2xl border border-primary/30">
<EmptyHeader>
<EmptyMedia variant="icon">
<ShieldCheck />
</EmptyMedia>
<EmptyTitle>{title}</EmptyTitle>
<EmptyDescription>{subtitle}</EmptyDescription>
</EmptyHeader>
<EmptyContent>
{phoneMasked && (
          <p className="text-xs font-mono font-bold text-primary">
            Sent to: {phoneMasked}
          </p>
        )}
</EmptyContent>
</Empty>

      {errorMessage && (
        <div className="p-3 bg-destructive/8 border border-destructive/30 text-destructive rounded-xl text-xs flex items-start gap-2">
          <AlertCircle className="w-4 h-4 text-destructive shrink-0 mt-0.5" />
          <span className="flex-1">{errorMessage}</span>
        </div>
      )}

      {successMessage && (
        <div className="p-3 bg-success/8 border border-success/30 text-success rounded-xl text-xs flex items-start gap-2">
          <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" />
          <span className="flex-1">{successMessage}</span>
        </div>
      )}

      <div>
        <label className="block text-xs font-semibold text-foreground text-center mb-2.5">
          Enter 6-Digit OTP Code
        </label>
        <div className="flex items-center justify-center gap-2 sm:gap-2.5" onPaste={handlePaste}>
          {digits.map((digit, idx) => (
            <Input
              key={idx}
              ref={(el) => {
                inputRefs.current[idx] = el;
              }}
              type="text"
              inputMode="numeric"
              autoComplete={idx === 0 ? 'one-time-code' : 'off'}
              maxLength={1}
              aria-label={`OTP digit ${idx + 1}`}
              value={digit}
              onChange={(e) => handleDigitChange(idx, e.target.value)}
              onKeyDown={(e) => handleKeyDown(idx, e)}
              onPaste={handlePaste}
              className="w-10 h-12 sm:w-12 sm:h-14 text-center text-lg sm:text-xl font-mono font-bold text-foreground bg-muted border border-border rounded-xl focus:outline-none focus:border-primary focus:ring-2 focus:ring-ring/20 focus:bg-card transition-all"
            />
          ))}
        </div>
      </div>

      <div className="flex items-center justify-between text-2xs text-muted-foreground px-1">
        <span className="inline-flex items-center gap-1 font-medium tabular-nums">
          <Clock className="w-3.5 h-3.5 text-primary" />
          {expirySecondsLeft > 0
            ? `Expires in ${formatTimer(expirySecondsLeft)}`
            : 'OTP expired — please resend'}
        </span>

        <Button variant="plain" size="plain"
          type="button"
          onClick={handleResendClick}
          disabled={cooldownLeft > 0 || resending}
          className="inline-flex items-center gap-1 font-bold text-primary hover:underline disabled:text-muted-foreground disabled:no-underline cursor-pointer disabled:cursor-not-allowed tabular-nums"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${resending ? 'animate-spin' : ''}`} />
          {resending
            ? 'Sending...'
            : cooldownLeft > 0
            ? `Resend in ${cooldownLeft}s`
            : 'Resend OTP'}
        </Button>
      </div>

      <Button variant="plain" size="plain"
        type="submit"
        disabled={loading || code.length !== 6 || expirySecondsLeft === 0}
        className="w-full py-3 px-4 bg-primary hover:bg-primary/90 text-primary-foreground font-bold text-xs sm:text-sm rounded-xl shadow-md transition-all cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
      >
        {loading ? 'Verifying OTP...' : submitLabel}
      </Button>

      {onBack && (
        <Button variant="plain" size="plain"
          type="button"
          onClick={onBack}
          className="w-full inline-flex items-center justify-center gap-1.5 text-xs font-semibold text-muted-foreground hover:text-foreground cursor-pointer pt-1"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          <span>{backLabel}</span>
        </Button>
      )}
    </form>
  );
};

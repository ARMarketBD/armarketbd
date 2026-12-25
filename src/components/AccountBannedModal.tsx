import React, { useEffect, useRef, useState } from 'react';
import { Ban, CalendarClock, Clock, Lock, LogOut, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { isProtectedSuperAdminSubject } from '../utils/rbacCatalog';
import { Button } from './ui/button';

function formatCountdown(targetIso: string | null | undefined, nowMs: number): {
  expired: boolean;
  label: string;
} {
  if (!targetIso) {
    return { expired: false, label: 'Until lifted by Super Admin' };
  }
  const diffMs = new Date(targetIso).getTime() - nowMs;
  if (Number.isNaN(diffMs) || diffMs <= 0) {
    return { expired: true, label: '00d 00h 00m 00s' };
  }
  const totalSec = Math.floor(diffMs / 1000);
  const days = Math.floor(totalSec / 86400);
  const hours = Math.floor((totalSec % 86400) / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  return {
    expired: false,
    label: `${String(days).padStart(2, '0')}d ${String(hours).padStart(2, '0')}h ${String(
      mins
    ).padStart(2, '0')}m ${String(secs).padStart(2, '0')}s`,
  };
}

function formatDateTime(iso: string | null | undefined, fallback: string): string {
  if (!iso) return fallback;
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return fallback;
  return parsed.toLocaleString();
}

export const AccountBannedModal: React.FC = () => {
  const { user, refreshUser, logout } = useAuth();
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [nowMs, setNowMs] = useState(() => Date.now());
  const lastExpiryRefreshAtRef = useRef<number>(0);

  const isProtected = isProtectedSuperAdminSubject(user);
  const isEmployee = Boolean(user && user.role === 'admin' && user.admin_type === 'employee');
  const isBannedBlocked = Boolean(user && !isProtected && user.is_banned);
  const isSuspendedBlocked = Boolean(user && !isProtected && isEmployee && user.is_suspended && !user.is_banned);

  useEffect(() => {
    lastExpiryRefreshAtRef.current = 0;
  }, [user?.id, user?.suspended_until, isSuspendedBlocked]);

  useEffect(() => {
    if (!isSuspendedBlocked) return;
    const timer = window.setInterval(() => {
      const nextNow = Date.now();
      setNowMs(nextNow);
      if (user?.suspended_until) {
        const untilMs = new Date(user.suspended_until).getTime();
        if (
          !Number.isNaN(untilMs) &&
          nextNow >= untilMs &&
          nextNow - lastExpiryRefreshAtRef.current >= 4000
        ) {
          lastExpiryRefreshAtRef.current = nextNow;
          refreshUser();
        }
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, [isSuspendedBlocked, user?.suspended_until, refreshUser]);

  if (!user || (!isBannedBlocked && !isSuspendedBlocked)) {
    return null;
  }

  const countdown = formatCountdown(user.suspended_until, nowMs);

  const handleLogout = async () => {
    setIsSigningOut(true);
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
    }
  };

  const isBan = isBannedBlocked;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-banned-title"
      data-testid={isBan ? 'account-banned-modal' : 'employee-suspended-modal'}
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-black/85 backdrop-blur-sm"
    >
      <div
        className={`relative w-full max-w-md bg-card rounded-2xl border shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200 ${
          isBan ? 'border-destructive/30' : 'border-warning/30'
        }`}
      >
        {/* Top Accent Banner */}
        <div
          className={`px-6 py-5 text-white ${
            isBan
              ? 'bg-gradient-to-r from-destructive via-destructive to-brand'
              : 'bg-gradient-to-r from-warning via-warning to-brand'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              {isBan ? <Ban className="w-6 h-6 text-white" /> : <Clock className="w-6 h-6 text-white" />}
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold uppercase tracking-wider">
                <Lock className="w-3 h-3" />
                {isBan ? 'Dashboard & Account Locked' : 'Temporary Suspension Active'}
              </div>
              <h2 id="account-banned-title" className="text-lg font-extrabold tracking-tight mt-1">
                {isBan
                  ? isEmployee
                    ? 'Account Banned'
                    : 'Your Account Has Been Banned'
                  : 'Account Suspended'}
              </h2>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          {!isBan && (
            <div className="p-3.5 rounded-xl bg-warning/8 border border-warning/30 text-center">
              <p className="text-[11px] font-bold uppercase tracking-wider text-warning">
                Remaining Suspension Time
              </p>
              <p
                data-testid="suspension-countdown-timer"
                className="text-2xl font-black font-mono text-warning mt-1"
              >
                {countdown.expired ? 'Verifying automatic restoration...' : countdown.label}
              </p>
            </div>
          )}

          <div
            className={`p-3.5 rounded-xl border flex items-start gap-3 ${
              isBan ? 'bg-destructive/8 border-destructive/30' : 'bg-warning/6 border-warning/30'
            }`}
          >
            <ShieldAlert
              className={`w-5 h-5 shrink-0 mt-0.5 ${isBan ? 'text-destructive' : 'text-warning'}`}
            />
            <div className="space-y-1 text-xs">
              <p className={`font-bold ${isBan ? 'text-destructive' : 'text-warning'}`}>
                {isBan ? 'Ban Reason' : 'Suspension Reason'}
              </p>
              <p className={`leading-relaxed ${isBan ? 'text-destructive' : 'text-warning'}`}>
                {isBan
                  ? user.ban_reason ||
                    'Your account has been banned for violating AR Market BD policies.'
                  : user.suspension_reason ||
                    'Your staff dashboard access has been temporarily suspended by Super Admin.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-muted border border-border p-3.5 text-xs space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground font-medium">Account Holder</span>
              <span className="font-bold text-foreground truncate">{user.name}</span>
            </div>
            {user.employee_id && (
              <div className="flex items-center justify-between gap-2">
                <span className="text-muted-foreground font-medium">Employee ID</span>
                <span className="font-mono font-bold text-primary">{user.employee_id}</span>
              </div>
            )}
            <div className="flex items-center justify-between gap-2">
              <span className="text-muted-foreground font-medium">Email</span>
              <span className="font-semibold text-foreground truncate">{user.email}</span>
            </div>

            {isBan ? (
              <div className="flex items-center justify-between gap-2 pt-1 border-t border-border">
                <span className="text-muted-foreground font-medium inline-flex items-center gap-1">
                  <CalendarClock className="w-3.5 h-3.5 text-destructive" />
                  Ban Date
                </span>
                <span data-testid="ban-date-value" className="font-semibold text-foreground text-right">
                  {formatDateTime(user.banned_at, 'Recorded by Administration')}
                </span>
              </div>
            ) : (
              <>
                <div className="flex items-center justify-between gap-2 pt-1 border-t border-border">
                  <span className="text-muted-foreground font-medium">Suspension Start Date</span>
                  <span data-testid="suspension-start-date" className="font-semibold text-foreground text-right">
                    {formatDateTime(user.suspended_at, 'Recorded by Administration')}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <span className="text-muted-foreground font-medium">Suspension Expiry Date</span>
                  <span data-testid="suspension-expiry-date" className="font-semibold text-foreground text-right">
                    {formatDateTime(user.suspended_until, 'Until lifted by Super Admin')}
                  </span>
                </div>
              </>
            )}
          </div>

          <div
            data-testid="contact-admin-message"
            className="rounded-xl bg-primary/5 border border-primary/20 px-3.5 py-2.5 text-xs text-foreground leading-relaxed"
          >
            <p className="font-bold text-primary mb-0.5">Contact Administrator</p>
            <p>
              {isBan
                ? 'All dashboard menus, APIs, and account actions are locked. Please contact your Super Administrator to review this ban or request assistance.'
                : 'All dashboard menus, APIs, and account actions remain locked until the suspension expires automatically or is lifted. Please contact your Super Administrator for assistance.'}
            </p>
          </div>

          <div className="pt-1">
            <Button
              type="button"
              data-testid="locked-logout-button"
              disabled={isSigningOut}
              onClick={handleLogout}
              size="lg" className="w-full"
            >
              <LogOut data-icon="inline-start" />
              <span>{isEmployee ? 'Logout' : 'Sign Out'}</span>
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
};

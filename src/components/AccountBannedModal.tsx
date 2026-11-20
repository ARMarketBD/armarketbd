import React, { useState } from 'react';
import { Ban, Lock, LogOut, RefreshCw, ShieldAlert } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export const AccountBannedModal: React.FC = () => {
  const { user, refreshUser, logout } = useAuth();
  const [isChecking, setIsChecking] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);

  if (!user || user.role === 'admin' || !user.is_banned) {
    return null;
  }

  const handleCheckStatus = async () => {
    setIsChecking(true);
    try {
      await refreshUser();
    } finally {
      setIsChecking(false);
    }
  };

  const handleSignOut = async () => {
    setIsSigningOut(true);
    try {
      await logout();
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="account-banned-title"
      data-testid="account-banned-modal"
      className="fixed inset-0 z-[100] flex items-center justify-center p-4 bg-slate-950/80 backdrop-blur-sm"
    >
      <div className="relative w-full max-w-md bg-white rounded-2xl border border-rose-200 shadow-2xl overflow-hidden animate-in zoom-in-95 duration-200">
        {/* Top Accent Banner */}
        <div className="bg-gradient-to-r from-rose-700 via-rose-600 to-slate-900 px-6 py-5 text-white">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-xl bg-white/15 border border-white/25 flex items-center justify-center shrink-0">
              <Ban className="w-6 h-6 text-white" />
            </div>
            <div>
              <div className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded bg-white/15 text-[10px] font-bold uppercase tracking-wider">
                <Lock className="w-3 h-3" />
                Dashboard &amp; Account Locked
              </div>
              <h2
                id="account-banned-title"
                className="text-lg font-extrabold tracking-tight mt-1"
              >
                Your Account Has Been Banned
              </h2>
            </div>
          </div>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-start gap-3">
            <ShieldAlert className="w-5 h-5 text-rose-600 shrink-0 mt-0.5" />
            <div className="space-y-1 text-xs">
              <p className="font-bold text-rose-950">Ban Notice from Administration</p>
              <p className="text-rose-800 leading-relaxed">
                {user.ban_reason ||
                  'Your account has been banned for violating AR Market BD community guidelines or marketplace policies.'}
              </p>
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">Account Holder</span>
              <span className="font-bold text-slate-900 truncate">{user.name}</span>
            </div>
            <div className="flex items-center justify-between gap-2">
              <span className="text-slate-500 font-medium">Email</span>
              <span className="font-semibold text-slate-700 truncate">{user.email}</span>
            </div>
          </div>

          <p className="text-xs text-slate-600 leading-relaxed">
            Your dashboard and all account activities remain locked while this ban is active. Once
            an Administrator unbans your account, access will be restored automatically.
          </p>

          <div className="flex items-center gap-2.5 pt-2">
            <button
              type="button"
              disabled={isChecking || isSigningOut}
              onClick={handleCheckStatus}
              className="flex-1 inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-[#008080] hover:bg-[#006666] text-white text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isChecking ? 'animate-spin' : ''}`} />
              <span>{isChecking ? 'Checking...' : 'Check Status'}</span>
            </button>

            <button
              type="button"
              disabled={isChecking || isSigningOut}
              onClick={handleSignOut}
              className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-slate-700 border border-slate-200 text-xs font-bold transition-colors cursor-pointer disabled:opacity-60"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sign Out</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

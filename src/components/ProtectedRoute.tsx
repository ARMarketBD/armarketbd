import React from 'react';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, ShieldCheck, Lock, ArrowLeft, LogIn, RefreshCw } from 'lucide-react';
import { Button } from './ui/button';

interface ProtectedRouteProps {
  allowedRoles?: Array<'admin' | 'seller' | 'buyer'>;
  children: React.ReactNode;
  onNavigateHome?: () => void;
  onOpenAuth?: () => void;
}

export const ProtectedRoute: React.FC<ProtectedRouteProps> = ({
  allowedRoles = ['admin'],
  children,
  onNavigateHome,
  onOpenAuth,
}) => {
  const { user, isAuthenticated, isLoading, logout } = useAuth();

  // 1. Loading State
  if (isLoading) {
    return (
      <div className="min-h-screen bg-muted/40 flex flex-col items-center justify-center p-6 text-center">
        <div className="w-14 h-14 rounded-2xl bg-primary/10 border border-primary/20 flex items-center justify-center text-primary mb-4 animate-pulse">
          <RefreshCw className="w-7 h-7 animate-spin" />
        </div>
        <h2 className="text-lg font-bold text-foreground tracking-tight">Verifying Security Authorization</h2>
        <p className="text-sm text-muted-foreground mt-1 max-w-sm">
          Checking your encrypted session credentials and role permissions...
        </p>
      </div>
    );
  }

  // 2. Unauthenticated State
  if (!isAuthenticated || !user) {
    return (
      <div className="min-h-screen bg-muted/40 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-card rounded-2xl border border-border shadow-xl p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-primary/8 border border-primary/30 text-primary flex items-center justify-center mx-auto mb-5 shadow-xs">
            <Lock className="w-8 h-8" />
          </div>

          <h2 className="text-xl font-bold text-foreground">Admin Authorization Required</h2>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            This protected Super Admin Portal is restricted to verified system administrators. Please sign in with your admin credentials to proceed.
          </p>

          <div className="mt-6 flex flex-col sm:flex-row gap-3">
            {onOpenAuth && (
              <Button
                type="button"
                onClick={onOpenAuth}
                size="lg" className="flex-1"
              >
                <LogIn data-icon="inline-start" />
                Sign In as Admin
              </Button>
            )}
            {onNavigateHome && (
              <Button
                type="button"
                onClick={onNavigateHome}
                variant="secondary" size="lg" className="flex-1"
              >
                <ArrowLeft data-icon="inline-start" />
                Return to Store
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 3. Unauthorized Role State (e.g. Buyer or Seller attempting to access Admin)
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen bg-muted/40 flex items-center justify-center p-4">
        <div className="max-w-md w-full bg-card rounded-2xl border border-destructive/20 shadow-xl p-8 text-center">
          <div className="w-16 h-16 rounded-2xl bg-destructive/8 border border-destructive/30 text-destructive flex items-center justify-center mx-auto mb-5 shadow-xs">
            <ShieldAlert className="w-8 h-8" />
          </div>

          <h2 className="text-xl font-bold text-foreground">Access Denied (HTTP 403)</h2>
          <p className="text-sm text-muted-foreground mt-2 leading-relaxed">
            Your account <span className="font-semibold text-foreground">{user.email}</span> is signed in with the role{' '}
            <span className="font-mono text-xs font-bold text-destructive uppercase bg-destructive/8 px-1.5 py-0.5 rounded">
              {user.role}
            </span>. This dashboard requires <strong className="text-foreground">Super Admin</strong> privileges.
          </p>

          <div className="mt-6 flex flex-col gap-2.5">
            <Button
              type="button"
              onClick={async () => {
                await logout({ redirectHome: false });
                if (onOpenAuth) onOpenAuth();
              }}
              size="lg" className="w-full"
            >
              <LogIn data-icon="inline-start" />
              Switch Account (Login as Admin)
            </Button>
            {onNavigateHome && (
              <Button
                type="button"
                onClick={onNavigateHome}
                variant="secondary" size="lg" className="w-full"
              >
                <ArrowLeft data-icon="inline-start" />
                Return to Store Home
              </Button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // 4. Authorized Access Granted
  return <>{children}</>;
};

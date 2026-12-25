import React from 'react';
import { useAuth } from '../context/AuthContext';
import { ShieldAlert, ShieldCheck, Lock, ArrowLeft, LogIn, RefreshCw } from 'lucide-react';
import { Button } from './ui/button';
import { Empty, EmptyHeader, EmptyMedia, EmptyTitle, EmptyDescription, EmptyContent } from './ui/empty';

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
        <Empty className="w-full bg-card rounded-2xl border border-border">
<EmptyHeader>
<EmptyMedia variant="icon">
<Lock />
</EmptyMedia>
<EmptyTitle>Admin Authorization Required</EmptyTitle>
<EmptyDescription>
            This protected Super Admin Portal is restricted to verified system administrators. Please sign in with your admin credentials to proceed.
          </EmptyDescription>
</EmptyHeader>
<EmptyContent>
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
</EmptyContent>
</Empty>
      </div>
    );
  }

  // 3. Unauthorized Role State (e.g. Buyer or Seller attempting to access Admin)
  if (allowedRoles && !allowedRoles.includes(user.role)) {
    return (
      <div className="min-h-screen bg-muted/40 flex items-center justify-center p-4">
        <Empty className="w-full bg-card rounded-2xl border border-destructive/20">
<EmptyHeader>
<EmptyMedia variant="icon">
<ShieldAlert />
</EmptyMedia>
<EmptyTitle>Access Denied (HTTP 403)</EmptyTitle>
<EmptyDescription>
            Your account <span className="font-semibold text-foreground">{user.email}</span> is signed in with the role{' '}
            <span className="font-mono text-xs font-bold text-destructive uppercase bg-destructive/8 px-1.5 py-0.5 rounded">
              {user.role}
            </span>. This dashboard requires <strong className="text-foreground">Super Admin</strong> privileges.
          </EmptyDescription>
</EmptyHeader>
<EmptyContent>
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
</EmptyContent>
</Empty>
      </div>
    );
  }

  // 4. Authorized Access Granted
  return <>{children}</>;
};

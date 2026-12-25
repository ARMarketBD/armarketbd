import React from 'react';
import { Button } from './ui/button';

interface AppErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class AppErrorBoundary extends React.Component<
  { children: React.ReactNode },
  AppErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): AppErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error?.message || 'Unexpected rendering error',
    };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    console.error('Storefront render boundary caught error:', error, info?.componentStack);
  }

  render() {
    if (this.state.hasError) {
      return (
        <div className="min-h-screen bg-muted/40 flex items-center justify-center p-6 font-sans text-foreground">
          <div className="max-w-md w-full bg-card rounded-2xl border border-border shadow-lg p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-primary/10 text-primary flex items-center justify-center mx-auto font-extrabold text-xl">
              AR
            </div>
            <h1 className="text-lg font-extrabold text-foreground">
              Something went wrong loading the page
            </h1>
            <p className="text-xs text-muted-foreground leading-relaxed">
              {this.state.errorMessage || 'Please reload to restore the storefront.'}
            </p>
            <Button
              type="button"
              onClick={() => window.location.reload()}
              size="lg"
            >
              Reload Storefront
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}

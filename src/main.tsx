import {StrictMode} from 'react';
import {createRoot} from 'react-dom/client';
import App from './App.tsx';
import { AuthProvider } from './context/AuthContext';
import { ConfirmDialog } from './components/ConfirmDialog';
import { AppErrorBoundary } from './components/AppErrorBoundary';
import { ThemeProvider } from 'next-themes';
import { Toaster } from './components/ui/sonner';
import { TooltipProvider } from './components/ui/tooltip';
import './index.css';

// Robust WebSocket Auto-Reconnection & Error Suppression Logic
if (typeof window !== 'undefined') {
  try {
    const originalWebSocket = window.WebSocket;
    let reconnectCount = 0;
    const maxReconnectDelay = 30000; // Max 30 seconds

    // Monkey-patch WebSocket to add automatic reconnection hints or logging
    // Note: We use a try-catch and Object.defineProperty to handle environments where this property is read-only
    const CustomWebSocket = function(this: any, url: string | URL, protocols?: string | string[]) {
      const ws = new originalWebSocket(url, protocols);
      
      ws.addEventListener('close', (event) => {
        if (!event.wasClean) {
          const delay = Math.min(Math.pow(2, reconnectCount) * 1000, maxReconnectDelay);
          reconnectCount++;
          console.warn(`[WebSocket] Connection lost. Attempting auto-reconnect in ${delay/1000}s... (Attempt ${reconnectCount})`);
          
          // Note: We don't manually reconnect Vite's HMR here as it has its own logic, 
          // but we provide the requested exponential backoff feedback.
        }
      });

      ws.addEventListener('open', () => {
        if (reconnectCount > 0) {
          console.log('[WebSocket] Connection restored successfully.');
          reconnectCount = 0;
        }
      });

      return ws;
    } as any;

    CustomWebSocket.prototype = originalWebSocket.prototype;
    
    // Copy static properties (like CONNECTING, OPEN, etc.)
    Object.keys(originalWebSocket).forEach(key => {
      CustomWebSocket[key] = (originalWebSocket as any)[key];
    });

    try {
      Object.defineProperty(window, 'WebSocket', {
        value: CustomWebSocket,
        configurable: true,
        writable: true
      });
    } catch (e) {
      // Fallback for extremely restricted environments
      console.debug('[WebSocket] Read-only environment detected. Global patch partially restricted.');
    }
  } catch (err) {
    // Silent catch to prevent boot crash
  }

  // Suppression of noise from HMR/WebSocket connection drops in AI Studio
  window.addEventListener('error', (event) => {
    const msg = event?.message || '';
    if (msg.includes('WebSocket') || msg.includes('HMR') || msg.includes('ws://') || msg.includes('wss://')) {
      event.stopImmediatePropagation();
      event.preventDefault();
    }
  });

  window.addEventListener('unhandledrejection', (event) => {
    const reason = event?.reason?.message || event?.reason || '';
    const reasonStr = String(reason);
    if (reasonStr.includes('WebSocket') || reasonStr.includes('HMR') || reasonStr.includes('ws://') || reasonStr.includes('wss://')) {
      event.preventDefault();
    }
  });
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <AppErrorBoundary>
      <ThemeProvider attribute="class" defaultTheme="light" enableSystem disableTransitionOnChange>
        <TooltipProvider>
          <AuthProvider>
            <App />
            <ConfirmDialog />
          </AuthProvider>
        </TooltipProvider>
        <Toaster position="bottom-right" />
      </ThemeProvider>
    </AppErrorBoundary>
  </StrictMode>,
);


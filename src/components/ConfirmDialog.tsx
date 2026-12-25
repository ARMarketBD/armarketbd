import { useEffect, useState } from 'react';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';

interface ConfirmRequest {
  title: string;
  description?: string;
  /** Text of the button that goes ahead. */
  action: string;
  destructive?: boolean;
}

let ask: ((request: ConfirmRequest) => Promise<boolean>) | null = null;

/** Asks the user to confirm. Resolves to false when they cancel, or when <ConfirmDialog /> is not on the page. */
export const confirmAction = (request: ConfirmRequest): Promise<boolean> => ask?.(request) ?? Promise.resolve(false);

/** Shows the questions of confirmAction(). Render it once, next to the app. */
export function ConfirmDialog() {
  const [request, setRequest] = useState<ConfirmRequest | null>(null);
  const [answer, setAnswer] = useState<{ resolve: (yes: boolean) => void } | null>(null);

  useEffect(() => {
    ask = (next) =>
      new Promise((resolve) => {
        setRequest(next);
        setAnswer({ resolve });
      });
    return () => {
      ask = null;
    };
  }, []);

  const close = (yes: boolean) => {
    answer?.resolve(yes);
    setAnswer(null);
  };

  return (
    <AlertDialog open={Boolean(answer)} onOpenChange={(open) => !open && close(false)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{request?.title}</AlertDialogTitle>
          <AlertDialogDescription className={request?.description ? undefined : 'sr-only'}>
            {request?.description || request?.title}
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant={request?.destructive ? 'destructive' : 'default'} onClick={() => close(true)}>
            {request?.action}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

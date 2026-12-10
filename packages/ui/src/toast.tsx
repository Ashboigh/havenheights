import { useCallback, useState } from 'react';
import type { ReactNode } from 'react';

export type ToastTone = 'info' | 'success' | 'error' | 'warning';

export interface ToastItem {
  id: string;
  title?: string;
  message: string;
  tone?: ToastTone;
}

export function ToastViewport({ toasts }: { toasts: ToastItem[] }) {
  if (toasts.length === 0) return null;
  return (
    <div className="sh-toast-viewport" aria-live="polite" aria-label="Notifications">
      {toasts.map((toast) => (
        <div key={toast.id} className={`sh-toast sh-toast--${toast.tone ?? 'info'}`} role="status">
          {toast.title ? <p className="sh-toast-title">{toast.title}</p> : null}
          <p className="sh-toast-message">{toast.message}</p>
        </div>
      ))}
    </div>
  );
}

export function useToasts() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismissToast = useCallback((id: string) => {
    setToasts((current) => current.filter((t) => t.id !== id));
  }, []);

  const pushToast = useCallback((toast: Omit<ToastItem, 'id'>) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const item: ToastItem = { ...toast, id };
    setToasts((current) => [...current, item]);
    return id;
  }, []);

  return {
    toasts,
    pushToast,
    dismissToast,
    ToastViewport: () => <ToastViewport toasts={toasts} />,
  };
}

export function ToastProvider({ children }: { children: ReactNode }) {
  return <>{children}</>;
}

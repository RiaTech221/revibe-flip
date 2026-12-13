import React, { createContext, useCallback, useContext, useRef, useState } from 'react';
import { AlertCircle, AlertTriangle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'info' | 'success' | 'warning' | 'danger';

export interface ToastItem {
  id: string;
  variant: ToastVariant;
  title?: string;
  message: string;
}

interface ToastContextType {
  showToast: (message: string, variant?: ToastVariant, title?: string) => void;
  dismissToast: (id: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

const TOAST_STYLES: Record<
  ToastVariant,
  {
    container: string;
    iconBox: string;
    Icon: React.FC<{ className?: string }>;
    defaultTitle: string;
  }
> = {
  info: {
    container: 'bg-white border-purple-200 text-slate-900',
    iconBox: 'bg-purple-100 text-purple-700',
    Icon: Info,
    defaultTitle: 'Information',
  },
  success: {
    container: 'bg-white border-emerald-200 text-slate-900',
    iconBox: 'bg-emerald-100 text-emerald-700',
    Icon: CheckCircle2,
    defaultTitle: 'Succès',
  },
  warning: {
    container: 'bg-white border-amber-200 text-slate-900',
    iconBox: 'bg-amber-100 text-amber-700',
    Icon: AlertTriangle,
    defaultTitle: 'Attention',
  },
  danger: {
    container: 'bg-white border-rose-200 text-slate-900',
    iconBox: 'bg-rose-100 text-rose-700',
    Icon: AlertCircle,
    defaultTitle: 'Erreur',
  },
};

export const ToastProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const timersRef = useRef<Map<string, number>>(new Map());

  const dismissToast = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer) {
      window.clearTimeout(timer);
      timersRef.current.delete(id);
    }
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const showToast = useCallback(
    (message: string, variant: ToastVariant = 'info', title?: string) => {
      const id = `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      setToasts((prev) => [...prev.slice(-2), { id, variant, title, message }]);

      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, 4500);
      timersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  return (
    <ToastContext.Provider value={{ showToast, dismissToast }}>
      {children}

      {toasts.length > 0 && (
        <div
          aria-live="polite"
          className="fixed bottom-5 right-4 left-4 sm:left-auto sm:w-96 z-[70] flex flex-col gap-2.5 pointer-events-none"
        >
          {toasts.map((toast) => {
            const style = TOAST_STYLES[toast.variant];
            const Icon = style.Icon;
            const role = toast.variant === 'danger' || toast.variant === 'warning' ? 'alert' : 'status';

            return (
              <div
                key={toast.id}
                role={role}
                className={`pointer-events-auto rounded-2xl border shadow-xl p-3.5 flex items-start gap-3 motion-safe:animate-fadeIn ${style.container}`}
              >
                <div
                  className={`w-9 h-9 rounded-xl flex items-center justify-center shrink-0 ${style.iconBox}`}
                >
                  <Icon className="w-4 h-4" aria-hidden="true" />
                </div>

                <div className="min-w-0 flex-1 pt-0.5">
                  <p className="text-xs font-black text-slate-900 leading-snug">
                    {toast.title || style.defaultTitle}
                  </p>
                  <p className="text-xs font-medium text-slate-600 leading-relaxed mt-0.5">
                    {toast.message}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => dismissToast(toast.id)}
                  aria-label="Fermer la notification"
                  className="p-1 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100 transition-colors cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            );
          })}
        </div>
      )}
    </ToastContext.Provider>
  );
};

export const useToast = (): ToastContextType => {
  const ctx = useContext(ToastContext);
  if (!ctx) {
    throw new Error('useToast must be used within a ToastProvider');
  }
  return ctx;
};

import React from 'react';
import { AlertCircle, CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';

export type AlertBannerVariant = 'info' | 'success' | 'warning' | 'danger';

export interface AlertBannerProps {
  variant?: AlertBannerVariant;
  title?: string;
  message: string;
  actionLabel?: string;
  onAction?: () => void;
  onDismiss?: () => void;
  className?: string;
}

const STYLES: Record<
  AlertBannerVariant,
  { container: string; iconColor: string; Icon: React.FC<{ className?: string }> }
> = {
  info: {
    container: 'bg-blue-50 border-blue-200 text-blue-900',
    iconColor: 'text-blue-700',
    Icon: Info,
  },
  success: {
    container: 'bg-emerald-50 border-emerald-200 text-emerald-900',
    iconColor: 'text-emerald-700',
    Icon: CheckCircle2,
  },
  warning: {
    container: 'bg-amber-50 border-amber-200 text-amber-900',
    iconColor: 'text-amber-700',
    Icon: AlertTriangle,
  },
  danger: {
    container: 'bg-red-50 border-red-200 text-red-900',
    iconColor: 'text-red-700',
    Icon: AlertCircle,
  },
};

/**
 * Bandeau de message système du Design System ReVibe FliP (US-39).
 * Utilise `role="alert"` pour les erreurs/alertes et `role="status"` pour les infos/succès.
 */
export const AlertBanner: React.FC<AlertBannerProps> = ({
  variant = 'info',
  title,
  message,
  actionLabel,
  onAction,
  onDismiss,
  className = '',
}) => {
  const { container, iconColor, Icon } = STYLES[variant];
  const role = variant === 'danger' || variant === 'warning' ? 'alert' : 'status';

  return (
    <div
      role={role}
      className={[
        'rounded-2xl border p-3.5 flex items-start justify-between gap-3 text-xs',
        container,
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      <div className="flex items-start gap-2.5 min-w-0">
        <Icon className={`w-4 h-4 mt-0.5 shrink-0 ${iconColor}`} aria-hidden="true" />
        <div className="space-y-0.5 min-w-0">
          {title && <p className="font-black leading-snug">{title}</p>}
          <p className="font-semibold leading-relaxed">{message}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {actionLabel && onAction && (
          <button
            type="button"
            onClick={onAction}
            className="px-3 py-1.5 rounded-xl bg-white/90 hover:bg-white border border-current/15 font-bold text-xs cursor-pointer transition-colors"
          >
            {actionLabel}
          </button>
        )}
        {onDismiss && (
          <button
            type="button"
            onClick={onDismiss}
            aria-label="Fermer le message"
            className="p-1 rounded-lg hover:bg-black/5 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>
    </div>
  );
};

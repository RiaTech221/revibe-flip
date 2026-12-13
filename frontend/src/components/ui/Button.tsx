import React from 'react';
import { Loader2 } from 'lucide-react';

export type ButtonVariant = 'primary' | 'secondary' | 'outline' | 'ghost' | 'danger';
export type ButtonSize = 'sm' | 'md' | 'lg';

export interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
  loading?: boolean;
  fullWidth?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-purple-700 hover:bg-purple-800 text-white shadow-sm shadow-purple-700/20 border border-transparent',
  secondary:
    'bg-purple-50 hover:bg-purple-100 text-purple-900 border border-purple-200',
  outline:
    'bg-white hover:bg-slate-50 text-slate-900 border border-slate-300',
  ghost:
    'bg-transparent hover:bg-slate-100 text-slate-700 border border-transparent',
  danger:
    'bg-red-600 hover:bg-red-700 text-white shadow-sm shadow-red-600/20 border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'h-9 px-3.5 text-xs rounded-xl gap-1.5',
  md: 'h-11 px-4 text-xs sm:text-sm rounded-2xl gap-2',
  lg: 'h-12 px-5 text-sm rounded-2xl gap-2',
};

/**
 * Bouton standard du Design System ReVibe FliP (US-39).
 * Garantit des contrastes WCAG AA, un focus clavier visible et un indicateur de chargement intégré.
 */
export const Button: React.FC<ButtonProps> = ({
  variant = 'primary',
  size = 'md',
  loading = false,
  fullWidth = false,
  leftIcon,
  rightIcon,
  disabled,
  className = '',
  children,
  type = 'button',
  ...rest
}) => {
  const isDisabled = Boolean(disabled || loading);

  return (
    <button
      type={type}
      disabled={isDisabled}
      aria-busy={loading || undefined}
      className={[
        'inline-flex items-center justify-center font-bold transition-all cursor-pointer',
        'focus:outline-none focus-visible:ring-2 focus-visible:ring-purple-700 focus-visible:ring-offset-2',
        'active:scale-[0.99] disabled:opacity-60 disabled:cursor-not-allowed disabled:active:scale-100',
        VARIANT_CLASSES[variant],
        SIZE_CLASSES[size],
        fullWidth ? 'w-full' : '',
        className,
      ]
        .filter(Boolean)
        .join(' ')}
      {...rest}
    >
      {loading ? (
        <Loader2 className="w-4 h-4 motion-safe:animate-spin shrink-0" aria-hidden="true" />
      ) : (
        leftIcon && <span className="shrink-0">{leftIcon}</span>
      )}
      <span>{children}</span>
      {!loading && rightIcon && <span className="shrink-0">{rightIcon}</span>}
    </button>
  );
};

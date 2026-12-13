import React, { useId } from 'react';

export interface InputProps extends React.InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  helperText?: string;
  error?: string | null;
  leftIcon?: React.ReactNode;
  rightElement?: React.ReactNode;
}

/**
 * Champ de saisie standard du Design System ReVibe FliP (US-39).
 * Lie automatiquement label, texte d'aide et message d'erreur pour les lecteurs d'écran.
 */
export const Input: React.FC<InputProps> = ({
  label,
  helperText,
  error,
  leftIcon,
  rightElement,
  id,
  className = '',
  disabled,
  ...rest
}) => {
  const generatedId = useId();
  const inputId = id || generatedId;
  const helperId = `${inputId}-helper`;
  const errorId = `${inputId}-error`;
  const describedBy = [error ? errorId : null, helperText ? helperId : null]
    .filter(Boolean)
    .join(' ') || undefined;

  return (
    <div className="space-y-1.5">
      {label && (
        <label htmlFor={inputId} className="block text-xs font-bold text-slate-800">
          {label}
        </label>
      )}
      <div className="relative flex items-center">
        {leftIcon && (
          <span
            aria-hidden="true"
            className="absolute left-3.5 text-slate-500 pointer-events-none flex items-center"
          >
            {leftIcon}
          </span>
        )}
        <input
          id={inputId}
          disabled={disabled}
          aria-invalid={Boolean(error) || undefined}
          aria-describedby={describedBy}
          className={[
            'w-full h-11 rounded-2xl bg-slate-50 border text-xs sm:text-sm text-slate-900',
            'placeholder:text-slate-500 font-medium transition-all',
            'focus:outline-none focus:bg-white focus:ring-2 focus:ring-purple-700/20',
            error
              ? 'border-red-500 focus:border-red-600'
              : 'border-slate-200 focus:border-purple-700',
            leftIcon ? 'pl-10' : 'pl-3.5',
            rightElement ? 'pr-11' : 'pr-3.5',
            'disabled:opacity-60 disabled:cursor-not-allowed',
            className,
          ]
            .filter(Boolean)
            .join(' ')}
          {...rest}
        />
        {rightElement && (
          <div className="absolute right-2.5 flex items-center">{rightElement}</div>
        )}
      </div>
      {error && (
        <p id={errorId} role="alert" className="text-xs font-semibold text-red-700">
          {error}
        </p>
      )}
      {!error && helperText && (
        <p id={helperId} className="text-[11px] text-slate-600">
          {helperText}
        </p>
      )}
    </div>
  );
};

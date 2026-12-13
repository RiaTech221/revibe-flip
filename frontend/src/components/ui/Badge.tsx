import React from 'react';

export type BadgeVariant = 'primary' | 'success' | 'warning' | 'danger' | 'info' | 'neutral';
export type BadgeSize = 'sm' | 'md';

export interface BadgeProps {
  variant?: BadgeVariant;
  size?: BadgeSize;
  dot?: boolean;
  children: React.ReactNode;
  className?: string;
}

const VARIANT_CLASSES: Record<BadgeVariant, { container: string; dot: string }> = {
  primary: {
    container: 'bg-purple-100 text-purple-900 border-purple-200',
    dot: 'bg-purple-700',
  },
  success: {
    container: 'bg-emerald-50 text-emerald-900 border-emerald-200',
    dot: 'bg-emerald-600',
  },
  warning: {
    container: 'bg-amber-50 text-amber-900 border-amber-200',
    dot: 'bg-amber-600',
  },
  danger: {
    container: 'bg-red-50 text-red-900 border-red-200',
    dot: 'bg-red-600',
  },
  info: {
    container: 'bg-blue-50 text-blue-900 border-blue-200',
    dot: 'bg-blue-600',
  },
  neutral: {
    container: 'bg-slate-100 text-slate-800 border-slate-200',
    dot: 'bg-slate-500',
  },
};

const SIZE_CLASSES: Record<BadgeSize, string> = {
  sm: 'px-2 py-0.5 text-[11px]',
  md: 'px-2.5 py-1 text-xs',
};

/**
 * Badge de statut et d'étiquette du Design System ReVibe FliP (US-39).
 */
export const Badge: React.FC<BadgeProps> = ({
  variant = 'neutral',
  size = 'md',
  dot = false,
  children,
  className = '',
}) => {
  const styles = VARIANT_CLASSES[variant];
  return (
    <span
      className={[
        'inline-flex items-center gap-1.5 rounded-full border font-bold whitespace-nowrap',
        styles.container,
        SIZE_CLASSES[size],
        className,
      ]
        .filter(Boolean)
        .join(' ')}
    >
      {dot && <span aria-hidden="true" className={`w-1.5 h-1.5 rounded-full ${styles.dot}`} />}
      <span>{children}</span>
    </span>
  );
};

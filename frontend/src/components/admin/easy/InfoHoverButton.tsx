import React, { useState } from 'react';
import { HelpCircle } from 'lucide-react';

interface InfoHoverButtonProps {
  title?: string;
  text: string;
  align?: 'left' | 'right' | 'center';
  position?: 'top' | 'bottom';
  variant?: 'light' | 'dark';
  label?: string;
}

/**
 * Bouton d'aide discret dont le texte explicatif reste masqué
 * jusqu'au survol (ou focus) sur le bouton lui-même.
 */
export const InfoHoverButton: React.FC<InfoHoverButtonProps> = ({
  title,
  text,
  align = 'right',
  position = 'bottom',
  variant = 'light',
  label = 'Afficher l’explication',
}) => {
  const [open, setOpen] = useState(false);

  const alignClasses =
    align === 'left'
      ? 'left-0'
      : align === 'center'
      ? 'left-1/2 -translate-x-1/2'
      : 'right-0';

  const positionClasses = position === 'top' ? 'bottom-full mb-2' : 'top-full mt-2';

  return (
    <div className="relative inline-flex items-center">
      <button
        type="button"
        aria-label={label}
        onMouseEnter={() => setOpen(true)}
        onMouseLeave={() => setOpen(false)}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onClick={(e) => {
          e.stopPropagation();
          setOpen((prev) => !prev);
        }}
        className={`w-6 h-6 rounded-full inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${
          variant === 'dark'
            ? 'bg-white/15 hover:bg-white/25 text-white/90'
            : 'bg-gray-100 hover:bg-purple-100 text-gray-500 hover:text-purple-700 border border-gray-200/80'
        }`}
      >
        <HelpCircle className="w-3.5 h-3.5" />
      </button>

      {open && (
        <div
          role="tooltip"
          className={`absolute ${positionClasses} ${alignClasses} z-50 w-64 sm:w-72 p-3 rounded-2xl bg-slate-900 text-white text-[11px] leading-relaxed shadow-xl border border-slate-700/80 pointer-events-none animate-fadeIn`}
        >
          {title && <div className="font-black text-purple-300 mb-1">{title}</div>}
          <p className="text-slate-100 font-medium">{text}</p>
        </div>
      )}
    </div>
  );
};

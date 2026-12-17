/**
 * Section Page d'Accueil : HomeCategoryScroll
 * 
 * Composant visuel et interactif de la page d'accueil ReVibe FliP (HomeCategoryScroll).
 */

import React, { useRef } from 'react';
import { Link } from 'react-router-dom';
import { ChevronLeft, ChevronRight, Sparkles } from 'lucide-react';
import { getCategoryIcon } from '../../utils/categoryIcons';
import { formatImageUrl } from '../../utils/imageUrl';

export interface VisualCategory {
  id: string;
  name: string;
  link: string;
  visual: string;
  iconName?: string;
  isSpecial?: boolean;
}

const ICON_BY_CATEGORY_ID: Record<string, { icon: string; bg: string; color: string }> = {
  '1': { icon: 'sparkles', bg: 'from-fuchsia-50 to-purple-100', color: 'text-purple-700' },
  '2': { icon: 'shirt', bg: 'from-indigo-50 to-blue-100', color: 'text-indigo-700' },
  '3': { icon: 'palette', bg: 'from-amber-50 to-orange-100', color: 'text-amber-700' },
  '4': { icon: 'footprints', bg: 'from-sky-50 to-cyan-100', color: 'text-sky-700' },
  '5': { icon: 'watch', bg: 'from-rose-50 to-pink-100', color: 'text-rose-700' },
  '6': { icon: 'baby', bg: 'from-emerald-50 to-teal-100', color: 'text-emerald-700' },
  '7': { icon: 'gem', bg: 'from-yellow-50 to-amber-100', color: 'text-amber-600' },
  '8': { icon: 'heart', bg: 'from-pink-50 to-rose-100', color: 'text-pink-700' },
  '9': { icon: 'shirt', bg: 'from-violet-50 to-purple-100', color: 'text-violet-700' },
  '10': { icon: 'moon', bg: 'from-indigo-50 to-violet-100', color: 'text-indigo-600' },
  '11': { icon: 'layers', bg: 'from-blue-50 to-sky-100', color: 'text-blue-700' },
  '12': { icon: 'shield', bg: 'from-slate-100 to-gray-200', color: 'text-slate-700' },
  '13': { icon: 'smile', bg: 'from-orange-50 to-rose-100', color: 'text-orange-700' },
  '14': { icon: 'home', bg: 'from-teal-50 to-emerald-100', color: 'text-teal-700' },
  '15': { icon: 'feather', bg: 'from-pink-50 to-fuchsia-100', color: 'text-fuchsia-700' },
  '16': { icon: 'watch', bg: 'from-cyan-50 to-sky-100', color: 'text-cyan-700' },
  '17': { icon: 'footprints', bg: 'from-amber-50 to-yellow-100', color: 'text-amber-700' },
  '18': { icon: 'baby', bg: 'from-lime-50 to-emerald-100', color: 'text-emerald-700' },
  '19': { icon: 'activity', bg: 'from-green-50 to-teal-100', color: 'text-green-700' },
  '20': { icon: 'tag', bg: 'from-emerald-50 to-green-100', color: 'text-emerald-700' },
  '21': { icon: 'award', bg: 'from-purple-50 to-amber-100', color: 'text-purple-700' },
};

const renderCategoryAvatar = (cat: VisualCategory) => {
  if (cat.isSpecial) {
    return (
      <div className="w-full h-full rounded-full aspect-square bg-gradient-to-tr from-purple-700 to-indigo-600 flex items-center justify-center text-white shadow-inner">
        <Sparkles className="w-7 h-7" />
      </div>
    );
  }
  const resolvedVisual =
    cat.visual && cat.visual !== '/placeholder-product.svg' ? formatImageUrl(cat.visual) : null;
  if (!resolvedVisual) {
    const meta = ICON_BY_CATEGORY_ID[cat.id] || {
      icon: cat.iconName || 'tag',
      bg: 'from-purple-50 to-slate-100',
      color: 'text-purple-700',
    };
    const Icon = getCategoryIcon(cat.iconName || meta.icon);
    return (
      <div className={`w-full h-full rounded-full aspect-square bg-gradient-to-br ${meta.bg} flex items-center justify-center ${meta.color}`}>
        <Icon className="w-7 h-7" />
      </div>
    );
  }
  return (
    <img
      src={resolvedVisual}
      alt={cat.name}
      loading="lazy"
      decoding="async"
      onError={(e) => {
        e.currentTarget.onerror = null;
        e.currentTarget.src = '/placeholder-product.svg';
      }}
      className="w-full h-full rounded-full aspect-square object-cover object-top"
    />
  );
};

interface HomeCategoryScrollProps {
  row1: VisualCategory[];
  row2: VisualCategory[];
}

export const HomeCategoryScroll: React.FC<HomeCategoryScrollProps> = ({ row1, row2 }) => {
  const categoryScrollRef = useRef<HTMLDivElement>(null);

  const scrollCategories = (direction: 'left' | 'right') => {
    if (categoryScrollRef.current) {
      const scrollAmount = direction === 'left' ? -320 : 320;
      categoryScrollRef.current.scrollBy({ left: scrollAmount, behavior: 'smooth' });
    }
  };

  return (
    <section className="my-7 sm:my-10">
      <style>{`
        .hide-category-scrollbar {
          -ms-overflow-style: none !important;
          scrollbar-width: none !important;
        }
        .hide-category-scrollbar::-webkit-scrollbar {
          display: none !important;
          width: 0px !important;
          height: 0px !important;
          background: transparent !important;
          opacity: 0 !important;
        }
        .hide-category-scrollbar::-webkit-scrollbar-thumb,
        .hide-category-scrollbar::-webkit-scrollbar-track {
          display: none !important;
          background: transparent !important;
          opacity: 0 !important;
        }
      `}</style>
      <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8">
        <div className="relative flex items-center">
          <button
            type="button"
            onClick={() => scrollCategories('left')}
            className="absolute -left-2 sm:-left-3 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-slate-50 text-slate-800 hover:text-purple-700 shadow-md border border-slate-200 flex items-center justify-center transition-all active:scale-90 cursor-pointer"
            title="Précédent (<)"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>

          <div
            ref={categoryScrollRef}
            data-no-scrollbar="true"
            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
            className="flex flex-col gap-4 sm:gap-6 overflow-x-auto scroll-smooth hide-category-scrollbar no-scrollbar scrollbar-none py-3 px-8 sm:px-12 w-full"
          >
            {/* LIGNE 1 */}
            <div className="flex items-center gap-4 sm:gap-6 shrink-0">
              {row1.map((cat) => (
                <Link
                  key={cat.id}
                  to={cat.link}
                  className="group flex flex-col items-center shrink-0 w-[80px] sm:w-[90px] transition-transform active:scale-95"
                >
                  <div className="w-[62px] h-[62px] sm:w-[72px] sm:h-[72px] rounded-full aspect-square overflow-hidden border-2 border-white ring-1 ring-slate-200/80 bg-slate-50 group-hover:ring-purple-400 group-hover:scale-105 transition-all shadow-xs">
                    {renderCategoryAvatar(cat)}
                  </div>
                  <span className="text-[11px] sm:text-xs font-bold text-slate-700 group-hover:text-purple-700 mt-1.5 text-center line-clamp-1">
                    {cat.name}
                  </span>
                </Link>
              ))}
            </div>

            {/* LIGNE 2 */}
            <div className="flex items-center gap-4 sm:gap-6 shrink-0">
              {row2.map((cat) => (
                <Link
                  key={cat.id}
                  to={cat.link}
                  className="group flex flex-col items-center shrink-0 w-[80px] sm:w-[90px] transition-transform active:scale-95"
                >
                  <div className="w-[62px] h-[62px] sm:w-[72px] sm:h-[72px] rounded-full aspect-square overflow-hidden border-2 border-white ring-1 ring-slate-200/80 bg-slate-50 group-hover:ring-purple-400 group-hover:scale-105 transition-all shadow-xs">
                    {renderCategoryAvatar(cat)}
                  </div>
                  <span className="text-[11px] sm:text-xs font-bold text-slate-700 group-hover:text-purple-700 mt-1.5 text-center line-clamp-1">
                    {cat.name}
                  </span>
                </Link>
              ))}
            </div>
          </div>

          <button
            type="button"
            onClick={() => scrollCategories('right')}
            className="absolute -right-2 sm:-right-3 z-20 w-9 h-9 sm:w-10 sm:h-10 rounded-full bg-white hover:bg-slate-50 text-slate-800 hover:text-purple-700 shadow-md border border-slate-200 flex items-center justify-center transition-all active:scale-90 cursor-pointer"
            title="Suivant (>)"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      </div>
    </section>
  );
};

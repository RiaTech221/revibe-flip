/**
 * Section Page d'Accueil : HomeHeroCarousel
 * 
 * Composant visuel et interactif de la page d'accueil ReVibe FliP (HomeHeroCarousel).
 */

import React from 'react';
import { Link } from 'react-router-dom';
import {
  ChevronLeft,
  ChevronRight,
  Sparkles,
} from 'lucide-react';

export interface HeroSlide {
  id: number;
  tag: string;
  title: string;
  subtitle: string;
  bgImage: string;
  themeGradient?: string;
  catalogLink: string;
  buttonText?: string;
  items: {
    title: string;
    price: string;
    image: string;
    link: string;
  }[];
}

interface HomeHeroCarouselProps {
  slides: HeroSlide[];
  currentSlide: number;
  setCurrentSlide: (index: number) => void;
  onPrevSlide: () => void;
  onNextSlide: () => void;
}

export const HomeHeroCarousel: React.FC<HomeHeroCarouselProps> = ({
  slides,
  currentSlide,
  setCurrentSlide,
  onPrevSlide,
  onNextSlide,
}) => {
  const slidePalettes = [
    'from-purple-700 via-purple-600 to-fuchsia-500',
    'from-indigo-700 via-purple-700 to-pink-500',
    'from-violet-700 via-indigo-600 to-sky-500',
    'from-amber-600 via-orange-500 to-rose-500',
    'from-emerald-600 via-teal-600 to-cyan-500',
  ];

  const leftCards = [
    {
      to: '/catalog?categoryId=1',
      title: 'Dressing Femme',
      subtitle: 'Robes, Wax & Tops chic',
      image: '/hero/dressing-femme.jpg',
      imagePosition: 'object-[center_22%]',
    },
    {
      to: '/catalog?categoryId=2',
      title: 'Élégance Homme',
      subtitle: 'Chemises col mao & lin',
      image: '/hero/elegance-homme.jpg',
      imagePosition: 'object-[center_18%]',
    },
    {
      to: '/catalog?categoryId=5',
      title: 'Cuir de Ngaye',
      subtitle: 'Maroquinerie artisanale',
      image: '/hero/cuir-ngaye.jpg',
      imagePosition: 'object-center',
    },
  ];

  const rightCards = [
    {
      to: '/catalog?categoryId=3',
      title: 'Boutiques Wax',
      subtitle: 'Woodin & Bazin Getzner',
      image: '/hero/boutiques-wax.jpg',
      imagePosition: 'object-[center_18%]',
    },
    {
      to: '/catalog?categoryId=4',
      title: 'Sneakers DKR',
      subtitle: 'Nike, Adidas vérifiées',
      image: '/hero/sneakers-dkr.jpg',
      imagePosition: 'object-[center_78%]',
    },
    {
      to: '/catalog?maxPrice=15000',
      title: 'Pépites < 15 000 F',
      subtitle: 'Les meilleures affaires',
      image: '/hero/pepites-prix.jpg',
      imagePosition: 'object-[center_22%]',
    },
  ];

  const renderSideBannerCard = (card: (typeof leftCards)[number]) => (
    <Link
      key={card.to}
      to={card.to}
      className="group relative flex-1 overflow-hidden rounded-2xl bg-slate-900 shadow-xs hover:shadow-md transition-all"
    >
      <img
        src={card.image}
        alt={card.title}
        loading="eager"
        decoding="async"
        className={`absolute inset-0 w-full h-full object-cover ${card.imagePosition} group-hover:scale-105 transition-transform duration-500`}
      />
      <div className="absolute inset-0 bg-gradient-to-r from-slate-950/85 via-slate-950/45 to-slate-950/10 group-hover:from-slate-950/80 transition-colors" />
      <div className="relative z-10 h-full px-4 py-2.5 flex items-center">
        <div className="max-w-[68%] min-w-0">
          <span className="block text-white text-[13px] font-black tracking-tight leading-tight drop-shadow-xs truncate">
            {card.title}
          </span>
          <span className="mt-0.5 block text-[11px] text-white/85 font-medium leading-tight truncate">
            {card.subtitle}
          </span>
        </div>
      </div>
    </Link>
  );

  return (
    <section className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 pt-4 pb-2">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-stretch">
        {/* COLONNE GAUCHE (3 BANNIÈRES PHOTO MODE AFRICAINE) */}
        <div className="hidden md:flex md:col-span-3 flex-col justify-between gap-2.5 h-[280px]">
          {leftCards.map(renderSideBannerCard)}
        </div>

        {/* COLONNE CENTRALE : CARROUSEL INSPIRÉ TRENDS (SHEIN) */}
        <div className="col-span-12 md:col-span-9 lg:col-span-6 relative rounded-2xl overflow-hidden shadow-md h-[250px] sm:h-[280px]">
          {slides.map((slide, idx) => {
            const isActive = idx === currentSlide;
            const palette = slidePalettes[idx % slidePalettes.length];
            const hasRealBg = slide.bgImage && slide.bgImage !== '/placeholder-product.svg';

            return (
              <div
                key={slide.id}
                className={`absolute inset-0 transition-opacity duration-500 bg-gradient-to-br ${palette} ${
                  isActive ? 'opacity-100 pointer-events-auto z-10' : 'opacity-0 pointer-events-none z-0'
                }`}
              >
                {hasRealBg && (
                  <img
                    src={slide.bgImage}
                    alt=""
                    aria-hidden="true"
                    onError={(e) => {
                      e.currentTarget.style.display = 'none';
                    }}
                    className="absolute inset-0 w-full h-full object-cover opacity-20 mix-blend-overlay"
                  />
                )}
                {/* Décor lumineux discret */}
                <div className="absolute -right-12 -top-12 w-56 h-56 rounded-full bg-white/15 blur-2xl pointer-events-none" />
                <div className="absolute -left-10 -bottom-12 w-48 h-48 rounded-full bg-black/10 blur-2xl pointer-events-none" />

                <div className="relative z-10 h-full px-11 sm:px-12 py-5 flex items-center justify-between gap-3 sm:gap-4">
                  {/* Bloc Texte / Trend à gauche */}
                  <div className="flex flex-col justify-between h-full min-w-0 flex-1 py-1">
                    <div className="space-y-1.5">
                      <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-white/20 backdrop-blur-xs text-white text-[10px] font-bold uppercase tracking-wider">
                        <Sparkles className="w-3 h-3" />
                        <span className="truncate">{slide.tag}</span>
                      </span>
                      <h2 className="text-lg sm:text-xl font-black text-white leading-snug tracking-tight line-clamp-2">
                        {slide.title}
                      </h2>
                      <p className="text-[11px] text-white/90 font-medium line-clamp-2">
                        {slide.subtitle}
                      </p>
                    </div>

                    <div>
                      <Link
                        to={slide.catalogLink}
                        className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-white hover:bg-purple-50 text-slate-900 hover:text-purple-700 text-[11px] font-bold shadow-sm transition-all active:scale-95"
                      >
                        <span>{slide.buttonText || 'Explorer'}</span>
                        <ChevronRight className="w-3.5 h-3.5" />
                      </Link>
                    </div>
                  </div>

                  {/* Mini-cartes encadrées façon SHEIN à droite */}
                  <div className="flex items-center gap-2.5 sm:gap-3 shrink-0">
                    {slide.items.slice(0, 2).map((it, itemIdx) => (
                      <Link
                        key={itemIdx}
                        to={it.link}
                        className={`group relative w-24 sm:w-28 h-32 sm:h-40 rounded-xl bg-white p-1.5 shadow-lg shrink-0 transition-transform hover:-translate-y-1 ${
                          itemIdx === 1 ? 'hidden sm:block' : ''
                        }`}
                        title={it.title}
                      >
                        <div className="relative w-full h-full rounded-lg overflow-hidden bg-slate-100">
                          <img
                            src={it.image || '/placeholder-product.svg'}
                            alt={it.title}
                            onError={(e) => {
                              e.currentTarget.onerror = null;
                              e.currentTarget.src = '/placeholder-product.svg';
                            }}
                            className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-300"
                          />
                          <div className="absolute bottom-1.5 left-1/2 -translate-x-1/2 whitespace-nowrap bg-white/95 backdrop-blur-xs text-slate-900 text-[10px] font-black px-2.5 py-0.5 rounded-full shadow-sm">
                            {it.price}
                          </div>
                        </div>
                      </Link>
                    ))}
                  </div>
                </div>
              </div>
            );
          })}

          {/* Boutons Flèches Précédent / Suivant épurés */}
          <button
            type="button"
            onClick={onPrevSlide}
            className="absolute left-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center shadow-sm transition-all active:scale-90 cursor-pointer"
            title="Précédent"
          >
            <ChevronLeft className="w-4 h-4" />
          </button>
          <button
            type="button"
            onClick={onNextSlide}
            className="absolute right-2 top-1/2 -translate-y-1/2 z-20 w-7 h-7 rounded-full bg-white/90 hover:bg-white text-slate-800 flex items-center justify-center shadow-sm transition-all active:scale-90 cursor-pointer"
            title="Suivant"
          >
            <ChevronRight className="w-4 h-4" />
          </button>

          {/* Indicateurs dots */}
          <div className="absolute bottom-2.5 inset-x-0 z-20 flex items-center justify-center gap-1.5">
            {slides.map((_, dotIdx) => (
              <button
                key={dotIdx}
                type="button"
                onClick={() => setCurrentSlide(dotIdx)}
                className={`h-1.5 rounded-full transition-all cursor-pointer ${
                  dotIdx === currentSlide
                    ? 'w-5 bg-white'
                    : 'w-1.5 bg-white/45 hover:bg-white/75'
                }`}
                title={`Aller au slide ${dotIdx + 1}`}
              />
            ))}
          </div>
        </div>

        {/* COLONNE DROITE (3 BANNIÈRES PHOTO MODE AFRICAINE) */}
        <div className="hidden lg:flex lg:col-span-3 flex-col justify-between gap-2.5 h-[280px]">
          {rightCards.map(renderSideBannerCard)}
        </div>
      </div>
    </section>
  );
};

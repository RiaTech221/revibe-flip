/**
 * Page d'Accueil Principale ReVibe FliP
 * 
 * Vitrine principale de la marketplace ReVibe FliP :
 *  * - Carrousel promotionnel interactif mettant en avant la protection séquestre et offres phares
 *  * - Défilement horizontal des catégories tendances et culturelles (Wax, Bazin, etc.)
 *  * - Sections vitrines (Nouveautés, Bonnes affaires, Tendances) avec cartes produits interactives
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { Sparkles } from 'lucide-react';
import { productApi, categoryApi } from '../services/api';
import { Product, Category } from '../types';
import { HomeHeroCarousel, HeroSlide } from '../components/home/HomeHeroCarousel';
import { HomeCategoryScroll, VisualCategory } from '../components/home/HomeCategoryScroll';
import { HomeShowcaseSection, ShowcaseTab } from '../components/home/HomeShowcaseSection';
import { MobileCategoryRow } from '../components/home/MobileCategoryRow';
import { MobileRecentFeed } from '../components/home/MobileRecentFeed';
import { formatImageUrl } from '../utils/imageUrl';
import { buildCatalogSearchUrl } from '../utils/catalogSearchHelpers';

export const HomePage: React.FC = () => {
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<string>('all');

  const visualCategoriesRow1: VisualCategory[] = [
    { id: 'all', name: 'Tout voir', link: '/catalog', visual: '/placeholder-product.svg', isSpecial: true },
    { id: '1', name: 'Femmes', link: '/catalog?categoryId=1', visual: '/api/uploads/categories/femmes.jpg' },
    { id: '2', name: 'Hommes', link: '/catalog?categoryId=2', visual: '/api/uploads/categories/hommes.jpg' },
    { id: '3', name: 'Wax & Bazin', link: '/catalog?categoryId=3', visual: '/api/uploads/categories/wax-bazin.jpg' },
    { id: '4', name: 'Chaussures', link: '/catalog?categoryId=4', visual: '/api/uploads/categories/chaussures.jpg' },
    { id: '5', name: 'Sacs & Cuir', link: '/catalog?categoryId=5', visual: '/api/uploads/categories/sacs-cuir.jpg' },
    { id: '6', name: 'Enfants', link: '/catalog?categoryId=6', visual: '/api/uploads/categories/enfants.jpg' },
    { id: '7', name: 'Bijoux', link: '/catalog?query=bijoux', visual: '/api/uploads/categories/bijoux.jpg' },
    { id: '8', name: 'Robes Soirée', link: '/catalog?query=robe', visual: '/api/uploads/categories/robes-soiree.jpg' },
    { id: '9', name: 'Tops & Blouses', link: '/catalog?query=top', visual: '/api/uploads/categories/tops-blouses.jpg' },
    { id: '10', name: 'Lingerie', link: '/catalog?query=lingerie', visual: '/api/uploads/categories/lingerie.jpg' },
  ];

  const visualCategoriesRow2: VisualCategory[] = [
    { id: '11', name: 'Jeans & Denim', link: '/catalog?query=jean', visual: '/api/uploads/categories/jeans-denim.jpg' },
    { id: '12', name: 'Vestes', link: '/catalog?query=veste', visual: '/api/uploads/categories/vestes.jpg' },
    { id: '13', name: 'Mode Curvy', link: '/catalog?query=curvy', visual: '/api/uploads/categories/mode-curvy.jpg' },
    { id: '14', name: 'Maison & Déco', link: '/catalog?categoryId=8', visual: '/api/uploads/categories/maison-deco.jpg' },
    { id: '15', name: 'Beauté & Soins', link: '/catalog?query=beaute', visual: '/api/uploads/categories/beaute-soins.jpg' },
    { id: '16', name: 'Accs Téléphone', link: '/catalog?query=accessoires', visual: '/api/uploads/categories/accs-telephone.jpg' },
    { id: '17', name: 'Sandales', link: '/catalog?query=sandale', visual: '/api/uploads/categories/sandales.jpg' },
    { id: '18', name: 'Bébés', link: '/catalog?query=bebe', visual: '/api/uploads/categories/bebes.jpg' },
    { id: '19', name: 'Sportswear', link: '/catalog?query=sport', visual: '/api/uploads/categories/sportswear.jpg' },
    { id: '20', name: '< 10 000 FCFA', link: '/catalog?maxPrice=10000', visual: '/api/uploads/categories/petits-prix.jpg' },
    { id: '21', name: 'Créateurs Dakar', link: '/catalog?query=artisanat', visual: '/api/uploads/categories/createurs-dakar.jpg' },
  ];

  const showcaseTabs: ShowcaseTab[] = [
    { id: 'all', label: '✨ Coups de Cœur ReVibe' },
    { id: 'femmes', label: 'Femmes', categoryId: 1, keywords: ['femme', 'robe', 'jupe', 'top', 'blouse', 'lingerie', 'tailleur'] },
    { id: 'hommes', label: 'Hommes', categoryId: 2, keywords: ['homme', 'chemise', 'pantalon', 'polo', 'costume', 'jean'] },
    { id: 'wax', label: 'Wax & Bazin Chic', categoryId: 3, keywords: ['wax', 'bazin', 'boubou', 'getzner', 'woodin', 'couture', 'teinté', 'vlisco', 'artisanat'] },
    { id: 'chaussures', label: 'Sneakers & Souliers', categoryId: 4, keywords: ['chaussure', 'basket', 'sneaker', 'sandale', 'air max', 'nike', 'adidas', 'stan smith', 'dunk', 'tropéziennes'] },
    { id: 'sacs', label: 'Sacs & Maroquinerie', categoryId: 5, keywords: ['sac', 'cuir', 'maroquinerie', 'cabas', 'pochette', 'ngaye', 'bandoulière'] },
    { id: 'petits-prix', label: 'Pépites < 10 000 F', maxPrice: 10000 },
  ];

  const formatSlidePrice = (amount: number) =>
    new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';

  const toSlideItem = (p: Product) => ({
    title: p.title,
    price: formatSlidePrice(p.price),
    image: formatImageUrl(p.images?.[0]),
    link: `/product/${p.id}`,
  });

  const matchesText = (p: Product, keywords: string[]) => {
    const target = `${p.title} ${p.description || ''}`.toLowerCase();
    return keywords.some((kw) => target.includes(kw));
  };

  const usedInTopSlides = new Set<number>();
  const pickItems = (
    predicate: (p: Product) => boolean,
    options?: { allowFallback?: boolean; preferUnused?: boolean }
  ) => {
    const matched = products.filter(predicate);
    const ordered = options?.preferUnused
      ? [
          ...matched.filter((p) => !usedInTopSlides.has(p.id)),
          ...matched.filter((p) => usedInTopSlides.has(p.id)),
        ]
      : matched;
    const source =
      ordered.length > 0
        ? ordered
        : options?.allowFallback
        ? products
        : [];
    const chosen = source.slice(0, 2);
    chosen.forEach((p) => usedInTopSlides.add(p.id));
    return chosen.map(toSlideItem);
  };

  const candidateSlides: (HeroSlide & { alwaysShow?: boolean })[] = [
    {
      id: 1,
      alwaysShow: true,
      tag: 'NOUVEAUTÉS FEMME',
      title: 'MODE & STYLE FEMME',
      subtitle: 'CHAPEAUX, ENSEMBLES & PIÈCES TENDANCE',
      bgImage: '',
      themeGradient: 'from-purple-950 via-slate-950/85 to-indigo-950/40',
      catalogLink: '/catalog?categoryId=1',
      buttonText: 'Voir la mode femme',
      items: pickItems((p) => (p as any).categoryId === 1, { allowFallback: true }),
    },
    {
      id: 2,
      alwaysShow: true,
      tag: 'SÉLECTION ROBES',
      title: 'ROBES & SOIRÉES',
      subtitle: 'DES ROBES CHIC JUSQU’À -70 % DU NEUF',
      bgImage: '',
      themeGradient: 'from-rose-950 via-slate-950/85 to-purple-950/40',
      catalogLink: '/catalog?categoryId=7',
      buttonText: 'Voir les robes',
      items: pickItems(
        (p) => (p as any).categoryId === 7 || matchesText(p, ['robe']),
        { allowFallback: false }
      ),
    },
    {
      id: 3,
      alwaysShow: true,
      tag: 'CHAUSSURES & STYLE',
      title: 'CHAUSSURES & TALONS',
      subtitle: 'TALONS, ENSEMBLES & SOULIERS TENDANCE',
      bgImage: '',
      themeGradient: 'from-violet-950 via-slate-950/85 to-indigo-950/40',
      catalogLink: '/catalog?categoryId=4',
      buttonText: 'Voir les chaussures',
      items: pickItems(
        (p) =>
          (p as any).categoryId === 4 ||
          matchesText(p, ['chaussure', 'talon', 'sandale', 'basket', 'sneaker', 'escarpin']),
        { allowFallback: false }
      ),
    },
    {
      id: 4,
      alwaysShow: true,
      tag: 'SACS & ACCESSOIRES',
      title: 'SACS & POCHETTES',
      subtitle: 'POCHETTES DE CÉRÉMONIE, SACOCHES & ACCESSOIRES',
      bgImage: '',
      themeGradient: 'from-amber-950 via-slate-950/85 to-rose-950/40',
      catalogLink: '/catalog?categoryId=5',
      buttonText: 'Voir les accessoires',
      items: pickItems(
        (p) =>
          (p as any).categoryId === 5 ||
          matchesText(p, ['pochette', 'sacoche', 'sac à', 'cabas', 'maroquinerie']),
        { allowFallback: false, preferUnused: true }
      ),
    },
    {
      id: 5,
      alwaysShow: true,
      tag: 'BONS PLANS DAKAR',
      title: 'PÉPITES À MOINS DE 10 000 FCFA',
      subtitle: 'MODE, BEAUTÉ & ACCESSOIRES À PETIT PRIX',
      bgImage: '',
      themeGradient: 'from-emerald-950 via-slate-950/85 to-teal-950/40',
      catalogLink: '/catalog?maxPrice=10000',
      buttonText: 'Voir les pépites',
      items: pickItems((p) => p.price <= 10000, { allowFallback: true, preferUnused: true }),
    },
    {
      id: 6,
      tag: 'MODE SÉNÉGALAISE',
      title: 'WAX & BAZIN CHIC',
      subtitle: 'BOUBOUS, WAX & CRÉATIONS TRADITIONNELLES',
      bgImage: '',
      themeGradient: 'from-purple-950 via-slate-950/85 to-amber-950/40',
      catalogLink: '/catalog?categoryId=3',
      buttonText: 'Voir le Wax & Bazin',
      items: pickItems((p) => (p as any).categoryId === 3, { allowFallback: false }),
    },
    {
      id: 7,
      tag: 'DRESSING HOMME',
      title: 'MODE & STYLE HOMME',
      subtitle: 'CHEMISES, SNEAKERS & TENUES CASUAL',
      bgImage: '',
      themeGradient: 'from-slate-950 via-indigo-950/85 to-purple-950/40',
      catalogLink: '/catalog?categoryId=2',
      buttonText: 'Voir la mode homme',
      items: pickItems((p) => (p as any).categoryId === 2, { allowFallback: false }),
    },
  ];

  const activeSlides = candidateSlides.filter((s) => s.items.length > 0);
  const heroSlides: HeroSlide[] =
    activeSlides.length > 0
      ? activeSlides
      : candidateSlides.filter((s) => s.alwaysShow);
  const safeCurrentSlide = heroSlides.length > 0 ? currentSlide % heroSlides.length : 0;

  const fetchData = async () => {
    try {
      setLoading(true);
      setLoadError(null);
      const [prodRes, catRes] = await Promise.allSettled([
        productApi.search({ limit: 24 }),
        categoryApi.getAll(),
      ]);

      if (prodRes.status === 'fulfilled' && prodRes.value?.data?.data?.content) {
        setProducts(prodRes.value.data.data.content);
      } else {
        setProducts([]);
        if (prodRes.status === 'rejected') {
          setLoadError("Impossible de charger les articles pour le moment. Vérifiez votre connexion et réessayez.");
        }
      }

      if (catRes.status === 'fulfilled' && catRes.value?.data?.data) {
        setCategories(catRes.value.data.data);
      }
    } catch {
      setProducts([]);
      setLoadError("Impossible de charger la vitrine pour le moment. Vérifiez votre connexion et réessayez.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // Défilement automatique du Carrousel Hero
  useEffect(() => {
    const timer = setInterval(() => {
      setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
    }, 6000);
    return () => clearInterval(timer);
  }, [heroSlides.length]);

  const handlePrevSlide = () => {
    setCurrentSlide((prev) => (prev === 0 ? heroSlides.length - 1 : prev - 1));
  };

  const handleNextSlide = () => {
    setCurrentSlide((prev) => (prev + 1) % heroSlides.length);
  };

  const currentTab = showcaseTabs.find((t) => t.id === activeShowcaseTab) || showcaseTabs[0];
  const displayedProducts = products.filter((prod) => {
    if (currentTab.id === 'all') return true;
    if (currentTab.maxPrice !== undefined) return prod.price <= currentTab.maxPrice;
    if (currentTab.categoryId && (prod as any).categoryId === currentTab.categoryId) return true;
    if (currentTab.keywords && currentTab.keywords.length > 0) {
      const searchTarget = `${prod.title} ${prod.description || ''} ${prod.brand || ''}`.toLowerCase();
      return currentTab.keywords.some((kw) => searchTarget.includes(kw.toLowerCase()));
    }
    return false;
  });

  const quickCategories =
    categories.length > 0
      ? categories.slice(0, 8).map((cat) => ({
          id: String(cat.id),
          label: cat.name,
          link: buildCatalogSearchUrl({ categoryId: cat.id }),
        }))
      : [
          { id: '1', label: 'Femmes', link: '/catalog?categoryId=1' },
          { id: '2', label: 'Hommes', link: '/catalog?categoryId=2' },
          { id: '3', label: 'Wax & Bazin', link: '/catalog?categoryId=3' },
          { id: '4', label: 'Chaussures', link: '/catalog?categoryId=4' },
          { id: '5', label: 'Sacs & Cuir', link: '/catalog?categoryId=5' },
          { id: '6', label: 'Enfants', link: '/catalog?categoryId=6' },
        ];

  return (
    <div className="min-h-screen bg-[#f8fafc] text-slate-800">
      {/* Accès rapides catégories — desktop uniquement : sur mobile la recherche
          et les filtres vivent dans l'onglet Catalogue (comme le natif) */}
      <section className="hidden sm:block bg-white border-b border-slate-200/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5">
          <div className="flex items-center justify-start gap-2 overflow-x-auto no-scrollbar py-0.5">
            <Link
              to="/catalog"
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-full bg-purple-700 text-white text-xs font-bold shrink-0 shadow-2xs hover:bg-purple-800 transition-colors"
            >
              <Sparkles className="w-3.5 h-3.5" />
              <span>Tout le catalogue</span>
            </Link>

            {loading && categories.length === 0
              ? [1, 2, 3, 4, 5, 6].map((i) => (
                  <div
                    key={i}
                    aria-hidden="true"
                    className="h-7 w-24 rounded-full bg-slate-100 motion-safe:animate-pulse shrink-0"
                  />
                ))
              : quickCategories.map((cat) => (
                  <Link
                    key={cat.id}
                    to={cat.link}
                    className="px-3.5 py-1.5 rounded-full bg-slate-100 hover:bg-purple-50 text-slate-700 hover:text-purple-700 border border-transparent hover:border-purple-200 text-xs font-bold shrink-0 transition-colors"
                  >
                    {cat.label}
                  </Link>
                ))}

            <Link
              to="/catalog?maxPrice=10000"
              className="px-3.5 py-1.5 rounded-full bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200/70 text-xs font-bold shrink-0 transition-colors"
            >
              &lt; 10 000 FCFA
            </Link>
          </div>
        </div>
      </section>

      {loading && products.length === 0 ? (
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
          <div
            aria-label="Chargement de la vitrine"
            className="h-52 sm:h-72 rounded-3xl bg-slate-200/70 motion-safe:animate-pulse"
          />
        </div>
      ) : (
        <HomeHeroCarousel
          slides={heroSlides}
          currentSlide={safeCurrentSlide}
          setCurrentSlide={setCurrentSlide}
          onPrevSlide={handlePrevSlide}
          onNextSlide={handleNextSlide}
        />
      )}

      <MobileCategoryRow categories={categories} />

      <div className="hidden sm:block">
        <HomeCategoryScroll
          row1={visualCategoriesRow1}
          row2={visualCategoriesRow2}
        />
      </div>

      <MobileRecentFeed products={products} loading={loading} />

      <div className="hidden sm:block">
        <HomeShowcaseSection
          tabs={showcaseTabs}
          activeTab={activeShowcaseTab}
          setActiveTab={setActiveShowcaseTab}
          products={displayedProducts}
          loading={loading}
          error={loadError}
          onRetry={fetchData}
        />
      </div>

    </div>
  );
};

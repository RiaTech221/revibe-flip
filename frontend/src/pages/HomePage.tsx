/**
 * Page d'Accueil Principale ReVibe FliP
 * 
 * Vitrine principale de la marketplace ReVibe FliP :
 *  * - Carrousel promotionnel interactif mettant en avant la protection séquestre et offres phares
 *  * - Défilement horizontal des catégories tendances et culturelles (Wax, Bazin, etc.)
 *  * - Sections vitrines (Nouveautés, Bonnes affaires, Tendances) avec cartes produits interactives
 */

import React, { useState, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Search, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { productApi, categoryApi } from '../services/api';
import { Product, Category } from '../types';
import { HomeHeroCarousel, HeroSlide } from '../components/home/HomeHeroCarousel';
import { HomeCategoryScroll, VisualCategory } from '../components/home/HomeCategoryScroll';
import { HomeShowcaseSection, ShowcaseTab } from '../components/home/HomeShowcaseSection';
import { HomeLoginPrompt } from '../components/home/HomeLoginPrompt';
import { formatImageUrl } from '../utils/imageUrl';
import { buildCatalogSearchUrl } from '../utils/catalogSearchHelpers';

export const HomePage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const navigate = useNavigate();
  const [showLoginPrompt, setShowLoginPrompt] = useState(true);
  const [heroSearch, setHeroSearch] = useState('');

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [currentSlide, setCurrentSlide] = useState(0);
  const [activeShowcaseTab, setActiveShowcaseTab] = useState<string>('all');

  const visualCategoriesRow1: VisualCategory[] = [
    { id: 'all', name: 'Tout voir', link: '/catalog', visual: '/placeholder-product.svg', isSpecial: true },
    { id: '1', name: 'Femmes', link: '/catalog?categoryId=1', visual: '/placeholder-product.svg' },
    { id: '2', name: 'Hommes', link: '/catalog?categoryId=2', visual: '/placeholder-product.svg' },
    { id: '3', name: 'Wax & Bazin', link: '/catalog?categoryId=3', visual: '/placeholder-product.svg' },
    { id: '4', name: 'Chaussures', link: '/catalog?categoryId=4', visual: '/placeholder-product.svg' },
    { id: '5', name: 'Sacs & Cuir', link: '/catalog?categoryId=5', visual: '/placeholder-product.svg' },
    { id: '6', name: 'Enfants', link: '/catalog?categoryId=6', visual: '/placeholder-product.svg' },
    { id: '7', name: 'Bijoux', link: '/catalog?query=bijoux', visual: '/placeholder-product.svg' },
    { id: '8', name: 'Robes Soirée', link: '/catalog?query=robe', visual: '/placeholder-product.svg' },
    { id: '9', name: 'Tops & Blouses', link: '/catalog?query=top', visual: '/placeholder-product.svg' },
    { id: '10', name: 'Lingerie', link: '/catalog?query=lingerie', visual: '/placeholder-product.svg' },
  ];

  const visualCategoriesRow2: VisualCategory[] = [
    { id: '11', name: 'Jeans & Denim', link: '/catalog?query=jean', visual: '/placeholder-product.svg' },
    { id: '12', name: 'Vestes', link: '/catalog?query=veste', visual: '/placeholder-product.svg' },
    { id: '13', name: 'Mode Curvy', link: '/catalog?query=curvy', visual: '/placeholder-product.svg' },
    { id: '14', name: 'Maison & Déco', link: '/catalog?categoryId=8', visual: '/placeholder-product.svg' },
    { id: '15', name: 'Beauté & Soins', link: '/catalog?query=beaute', visual: '/placeholder-product.svg' },
    { id: '16', name: 'Accs Téléphone', link: '/catalog?query=accessoires', visual: '/placeholder-product.svg' },
    { id: '17', name: 'Sandales', link: '/catalog?query=sandale', visual: '/placeholder-product.svg' },
    { id: '18', name: 'Bébés', link: '/catalog?query=bebe', visual: '/placeholder-product.svg' },
    { id: '19', name: 'Sportswear', link: '/catalog?query=sport', visual: '/placeholder-product.svg' },
    { id: '20', name: '< 10 000 FCFA', link: '/catalog?maxPrice=10000', visual: '/placeholder-product.svg' },
    { id: '21', name: 'Créateurs Dakar', link: '/catalog?query=artisanat', visual: '/placeholder-product.svg' },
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

  const buildSlideItems = (predicate: (p: Product) => boolean) => {
    const matched = products.filter(predicate);
    const source = matched.length > 0 ? matched : products;
    return source.slice(0, 2).map((p) => ({
      title: p.title,
      price: formatSlidePrice(p.price),
      image: formatImageUrl(p.images?.[0]),
      link: `/product/${p.id}`,
    }));
  };

  const heroSlides: HeroSlide[] = [
    {
      id: 1,
      tag: 'FÊTES & SOIRÉES DAKAR',
      title: 'FÊTES DE FIN D’ANNÉE',
      subtitle: 'MODE SÉNÉGALAISE FESTIVE & LOOKS COCOONING',
      bgImage: '',
      themeGradient: 'from-rose-950 via-slate-950/85 to-purple-950/40',
      catalogLink: '/catalog?categoryId=3',
      buttonText: 'Achetez maintenant',
      items: buildSlideItems((p) => (p as any).categoryId === 3),
    },
    {
      id: 2,
      tag: 'SÉLECTION SPÉCIALE DAKAR',
      title: 'ROBES & WAX TENDANCE',
      subtitle: 'JUSQU’À -70% PAR RAPPORT AU NEUF',
      bgImage: '',
      themeGradient: 'from-purple-950 via-slate-950/85 to-indigo-950/40',
      catalogLink: '/catalog?categoryId=1',
      buttonText: 'Découvrir la sélection',
      items: buildSlideItems((p) => (p as any).categoryId === 1),
    },
    {
      id: 3,
      tag: 'STREETWEAR SÉNÉGAL',
      title: 'SNEAKERS & CASUAL HOMME',
      subtitle: 'AUTHENTIQUES & VÉRIFIÉES AVANT EXPÉDITION',
      bgImage: '',
      themeGradient: 'from-emerald-950 via-slate-950/85 to-teal-950/40',
      catalogLink: '/catalog?categoryId=4',
      buttonText: 'Voir les sneakers',
      items: buildSlideItems((p) => (p as any).categoryId === 4 || (p as any).categoryId === 2),
    },
    {
      id: 4,
      tag: 'ARTISANAT LOCAL SÉNÉGALAIS',
      title: 'MAROQUINERIE DE NGAYE',
      subtitle: 'SACS & ACCESSOIRES EN CUIR VÉRITABLE',
      bgImage: '',
      themeGradient: 'from-amber-950 via-slate-950/85 to-orange-950/40',
      catalogLink: '/catalog?categoryId=5',
      buttonText: 'Soutenir les artisans',
      items: buildSlideItems((p) => (p as any).categoryId === 5),
    },
    {
      id: 5,
      tag: 'BONS PLANS DAKAR',
      title: 'PÉPITES À MOINS DE 10 000 FCFA',
      subtitle: 'RENOUVELEZ VOTRE GARDE-ROBE À PETIT PRIX',
      bgImage: '',
      themeGradient: 'from-blue-950 via-slate-950/85 to-cyan-950/40',
      catalogLink: '/catalog?maxPrice=10000',
      buttonText: 'Voir les pépites',
      items: buildSlideItems((p) => p.price <= 10000),
    },
  ];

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
    if (currentTab.categoryId && (prod as any).categoryId === currentTab.categoryId) return true;
    if (currentTab.maxPrice && prod.price <= currentTab.maxPrice) return true;
    if (currentTab.keywords && currentTab.keywords.length > 0) {
      const searchTarget = `${prod.title} ${prod.description || ''} ${prod.brand || ''}`.toLowerCase();
      return currentTab.keywords.some((kw) => searchTarget.includes(kw.toLowerCase()));
    }
    return true;
  });

  const handleHeroSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    navigate(buildCatalogSearchUrl({ query: heroSearch }));
  };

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
      {/* Bandeau immédiat au-dessus du pli : Recherche mobile (desktop déjà dans Navbar) + Catégories */}
      <section className="bg-white border-b border-slate-200/80">
        <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-2.5">
          <form
            onSubmit={handleHeroSearchSubmit}
            className="flex sm:hidden items-center gap-2 mb-3"
          >
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={heroSearch}
                onChange={(e) => setHeroSearch(e.target.value)}
                placeholder="Rechercher un article, une marque..."
                aria-label="Rechercher un article"
                className="w-full pl-10 pr-3 py-2.5 rounded-2xl bg-slate-50 border border-slate-200 text-xs font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:bg-white focus:border-purple-700"
              />
            </div>
            <button
              type="submit"
              className="px-4 py-2.5 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black shadow-sm transition-colors cursor-pointer shrink-0"
            >
              Rechercher
            </button>
          </form>

          {/* Catégories visibles immédiatement (jamais coupées à gauche) */}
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
          currentSlide={currentSlide}
          setCurrentSlide={setCurrentSlide}
          onPrevSlide={handlePrevSlide}
          onNextSlide={handleNextSlide}
        />
      )}

      <HomeCategoryScroll
        row1={visualCategoriesRow1}
        row2={visualCategoriesRow2}
      />

      <HomeShowcaseSection
        tabs={showcaseTabs}
        activeTab={activeShowcaseTab}
        setActiveTab={setActiveShowcaseTab}
        products={displayedProducts}
        loading={loading}
        error={loadError}
        onRetry={fetchData}
      />

      <HomeLoginPrompt
        show={!isAuthenticated && showLoginPrompt}
        onClose={() => setShowLoginPrompt(false)}
      />
    </div>
  );
};

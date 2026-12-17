/**
 * Page Catalogue et Recherche de Produits ReVibe FliP
 * 
 * Interface principale d'exploration des articles en vente :
 *  * - Grille de produits responsive avec pagination
 *  * - Filtres latéraux par catégorie, prix, état, pays et options de livraison
 *  * - Barre de tri dynamique (prix croissant/décroissant, nouveautés, popularité)
 */

import React, { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { productApi, categoryApi } from '../services/api';
import { Product, Category } from '../types';
import { Search, X } from 'lucide-react';
import { CatalogSortBar } from '../components/catalog/CatalogSortBar';
import { CatalogQuickPills } from '../components/catalog/CatalogQuickPills';
import { CatalogActiveFilters } from '../components/catalog/CatalogActiveFilters';
import { CatalogFilterSidebar } from '../components/catalog/CatalogFilterSidebar';
import { CatalogGrid } from '../components/catalog/CatalogGrid';
import { ProductQuickViewModal } from '../components/catalog/ProductQuickViewModal';
import { countActiveCatalogFilters } from '../utils/catalogSearchHelpers';

export const CatalogPage: React.FC = () => {
  const [searchParams, setSearchParams] = useSearchParams();

  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [totalElements, setTotalElements] = useState<number>(0);
  const [loading, setLoading] = useState<boolean>(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState<number>(0);

  // Filtres principaux
  const [query, setQuery] = useState(searchParams.get('query') || '');
  const [categoryId, setCategoryId] = useState(searchParams.get('categoryId') || '');
  const [selectedSubcategory, setSelectedSubcategory] = useState<string>(searchParams.get('subcategory') || '');
  const [condition, setCondition] = useState<string>(searchParams.get('condition') || '');
  const [minPrice, setMinPrice] = useState<string>(searchParams.get('minPrice') || '');
  const [maxPrice, setMaxPrice] = useState<string>(searchParams.get('maxPrice') || '');
  const [selectedSize, setSelectedSize] = useState<string>(searchParams.get('size') || '');
  const [selectedColor, setSelectedColor] = useState<string>(searchParams.get('color') || '');
  const [selectedFabric, setSelectedFabric] = useState<string>(searchParams.get('fabric') || '');
  const [city, setCity] = useState<string>(searchParams.get('city') || '');
  const [sortBy, setSortBy] = useState<string>('createdAt');
  const [sortDir, setSortDir] = useState<string>('desc');

  // Synchronisation lorsque l'URL change depuis la Navbar ou le Footer (déjà sur /catalog)
  const searchParamsKey = searchParams.toString();
  useEffect(() => {
    setQuery(searchParams.get('query') || '');
    setCategoryId(searchParams.get('categoryId') || '');
    setSelectedSubcategory(searchParams.get('subcategory') || '');
    setCondition(searchParams.get('condition') || '');
    setMinPrice(searchParams.get('minPrice') || '');
    setMaxPrice(searchParams.get('maxPrice') || '');
    setSelectedSize(searchParams.get('size') || '');
    setSelectedColor(searchParams.get('color') || '');
    setSelectedFabric(searchParams.get('fabric') || '');
    setCity(searchParams.get('city') || '');
    const sortParam = searchParams.get('sort');
    if (sortParam === 'newest') {
      setSortBy('createdAt');
      setSortDir('desc');
    } else if (sortParam === 'price_asc') {
      setSortBy('price');
      setSortDir('asc');
    } else if (sortParam === 'price_desc') {
      setSortBy('price');
      setSortDir('desc');
    }
  }, [searchParamsKey]);

  // Filtres rapides horizontaux
  const [under10kOnly, setUnder10kOnly] = useState<boolean>(false);
  const [dakarOnly, setDakarOnly] = useState<boolean>(false);
  const [topConditionOnly, setTopConditionOnly] = useState<boolean>(false);

  const [isMobileFilterOpen, setIsMobileFilterOpen] = useState(false);
  const [quickViewProduct, setQuickViewProduct] = useState<Product | null>(null);

  const categorySubcategories: Record<string, { label: string; query: string }[]> = {
    '1': [
      { label: 'Tops, blouses & chemisiers pour femmes', query: 'top' },
      { label: 'Bas & jupes pour femme', query: 'jupe' },
      { label: 'Robes & tenues de soirée', query: 'robe' },
      { label: 'Jeans & pantalons pour femmes', query: 'pantalon' },
      { label: 'Costumes & tailleurs pour femmes', query: 'costume' },
      { label: 'Ensembles assortis & Wax', query: 'ensemble' },
      { label: 'Vêtements d’extérieur & vestes', query: 'veste' },
      { label: 'Combinaisons chic', query: 'combinaison' },
    ],
    '2': [
      { label: 'Chemises col mao & lin pour hommes', query: 'chemise' },
      { label: 'Pantalons, jeans & chinos', query: 'pantalon' },
      { label: 'Polos & t-shirts pour hommes', query: 'polo' },
      { label: 'Boubous & caftans traditionnels', query: 'boubou' },
      { label: 'Costumes, vestes & blazers', query: 'costume' },
      { label: 'Sweats & vestes légères', query: 'veste' },
    ],
    '3': [
      { label: 'Grands Boubous Bazin Getzner Riche', query: 'bazin' },
      { label: 'Robes & ensembles Wax Woodin', query: 'woodin' },
      { label: 'Couture sénégalaise brodée main', query: 'brodé' },
      { label: 'Coupons & tissus au mètre', query: 'tissu' },
      { label: 'Accessoires & étoles Wax', query: 'étole' },
    ],
    '4': [
      { label: 'Baskets & sneakers Nike / Adidas', query: 'basket sneaker' },
      { label: 'Sandales cuir & nu-pieds touareg', query: 'sandale' },
      { label: 'Talons hauts & escarpins', query: 'talon' },
      { label: 'Mocassins & chaussures de ville', query: 'mocassin' },
      { label: 'Mules & claquettes', query: 'mule' },
    ],
    '5': [
      { label: 'Sacs cabas & sacs à main', query: 'sac' },
      { label: 'Cuir artisanal de Ngaye Mékhé', query: 'ngaye' },
      { label: 'Pochettes & sacs bandoulière', query: 'pochette' },
      { label: 'Portefeuilles & ceintures cuir', query: 'portefeuille' },
    ],
    '6': [
      { label: 'Filles (Robes & Ensembles)', query: 'fille' },
      { label: 'Garçons (Chemises & Pantalons)', query: 'garçon' },
      { label: 'Bébés & Naissance', query: 'bébé' },
      { label: 'Ensembles & pyjamas', query: 'ensemble' },
    ],
  };

  useEffect(() => {
    categoryApi
      .getAll()
      .then((res) => {
        if (res?.data?.data) setCategories(res.data.data);
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const fetchCatalog = async () => {
      try {
        setLoading(true);
        setLoadError(null);
        const params: any = {
          page: 0,
          limit: 40,
          sortBy,
          sortDir,
        };

        if (query) params.query = query;
        if (categoryId) params.categoryId = categoryId;
        if (condition) params.condition = condition;
        if (minPrice) params.minPrice = minPrice;
        if (maxPrice) params.maxPrice = maxPrice;
        if (selectedSize) params.size = selectedSize;
        if (city) params.city = city;

        const res = await productApi.search(params);
        const list = res?.data?.data?.content || [];

        // Filtrage côté client pour les affinements visuels
        let filtered = [...list];

        if (query) {
          const q = query.toLowerCase();
          filtered = filtered.filter(
            (p) =>
              p.title.toLowerCase().includes(q) ||
              (p.description && p.description.toLowerCase().includes(q)) ||
              (p.brand && p.brand.toLowerCase().includes(q))
          );
        }

        if (categoryId) {
          filtered = filtered.filter((p) => String((p as any).categoryId) === String(categoryId));
        }

        if (selectedSubcategory) {
          const subQuery = selectedSubcategory.toLowerCase();
          filtered = filtered.filter(
            (p) =>
              p.title.toLowerCase().includes(subQuery) ||
              (p.description && p.description.toLowerCase().includes(subQuery))
          );
        }

        if (under10kOnly) {
          filtered = filtered.filter((p) => p.price <= 10000);
        } else if (maxPrice) {
          filtered = filtered.filter((p) => p.price <= Number(maxPrice));
        }

        if (minPrice) {
          filtered = filtered.filter((p) => p.price >= Number(minPrice));
        }

        if (dakarOnly) {
          filtered = filtered.filter((p) => (p.locationCity || '').toLowerCase().includes('dakar'));
        } else if (city) {
          filtered = filtered.filter((p) => (p.locationCity || '').toLowerCase().includes(city.toLowerCase()));
        }

        if (topConditionOnly) {
          filtered = filtered.filter(
            (p) => p.condition === 'NEW_WITH_TAG' || p.condition === 'VERY_GOOD'
          );
        } else if (condition) {
          filtered = filtered.filter((p) => p.condition === condition);
        }

        if (selectedSize) {
          filtered = filtered.filter((p) => p.size === selectedSize);
        }

        if (selectedColor) {
          filtered = filtered.filter((p) => (p.color || '').toLowerCase().includes(selectedColor.toLowerCase()));
        }

        if (selectedFabric) {
          const fab = selectedFabric.toLowerCase();
          filtered = filtered.filter(
            (p) =>
              p.title.toLowerCase().includes(fab) ||
              (p.description && p.description.toLowerCase().includes(fab))
          );
        }

        // Tri local
        if (sortBy === 'price') {
          filtered.sort((a, b) => (sortDir === 'asc' ? a.price - b.price : b.price - a.price));
        }

        setProducts(filtered);
        setTotalElements(filtered.length);
      } catch {
        setProducts([]);
        setTotalElements(0);
        setLoadError('Impossible de charger le catalogue pour le moment. Vérifiez votre connexion et réessayez.');
      } finally {
        setLoading(false);
      }
    };

    fetchCatalog();
  }, [
    query,
    categoryId,
    selectedSubcategory,
    condition,
    minPrice,
    maxPrice,
    selectedSize,
    selectedColor,
    selectedFabric,
    city,
    sortBy,
    sortDir,
    under10kOnly,
    dakarOnly,
    topConditionOnly,
    reloadNonce,
  ]);

  // Fermer le tiroir de filtres mobile avec Échap ou le bouton retour mobile
  useEffect(() => {
    if (!isMobileFilterOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    let closedByPopState = false;
    let pushedHistory = false;
    if (typeof window !== 'undefined' && window.history?.pushState) {
      const currentState =
        window.history.state && typeof window.history.state === 'object'
          ? window.history.state
          : {};
      window.history.pushState({ ...currentState, __revibeCatalogFilterDrawer: true }, '');
      pushedHistory = true;
    }

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setIsMobileFilterOpen(false);
      }
    };
    const handlePopState = () => {
      closedByPopState = true;
      setIsMobileFilterOpen(false);
    };

    document.addEventListener('keydown', handleKeyDown);
    window.addEventListener('popstate', handlePopState);
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      window.removeEventListener('popstate', handlePopState);
      document.body.style.overflow = prevOverflow;
      if (
        pushedHistory &&
        !closedByPopState &&
        typeof window !== 'undefined' &&
        window.history?.state?.__revibeCatalogFilterDrawer
      ) {
        window.history.back();
      }
    };
  }, [isMobileFilterOpen]);

  const handleResetAll = () => {
    setQuery('');
    setCategoryId('');
    setSelectedSubcategory('');
    setCondition('');
    setMinPrice('');
    setMaxPrice('');
    setSelectedSize('');
    setSelectedColor('');
    setSelectedFabric('');
    setCity('');
    setUnder10kOnly(false);
    setDakarOnly(false);
    setTopConditionOnly(false);
    setSearchParams({});
  };

  const handleClearFilter = (key: string) => {
    if (key === 'query') setQuery('');
    if (key === 'categoryId') {
      setCategoryId('');
      setSelectedSubcategory('');
    }
    if (key === 'selectedSubcategory') setSelectedSubcategory('');
    if (key === 'price') {
      setMinPrice('');
      setMaxPrice('');
      setUnder10kOnly(false);
    }
    if (key === 'condition') {
      setCondition('');
      setTopConditionOnly(false);
    }
    if (key === 'selectedSize') setSelectedSize('');
    if (key === 'selectedColor') setSelectedColor('');
    if (key === 'selectedFabric') setSelectedFabric('');
    if (key === 'city') {
      setCity('');
      setDakarOnly(false);
    }
  };

  const activeFiltersCount = countActiveCatalogFilters({
    query,
    categoryId,
    selectedSubcategory,
    condition,
    minPrice,
    maxPrice,
    selectedSize,
    selectedColor,
    selectedFabric,
    city,
    under10kOnly,
    dakarOnly,
    topConditionOnly,
  });

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-4 space-y-4">
      {/* 0. Recherche directe mobile (sur desktop, la barre de recherche est dans la Navbar) */}
      <div className="relative sm:hidden">
        <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
        <input
          type="search"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Filtrer par mot-clé, marque, tissu..."
          aria-label="Rechercher dans le catalogue"
          className="w-full pl-10 pr-10 py-2.5 rounded-2xl bg-white border border-slate-200 text-xs sm:text-sm font-medium text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-purple-700 focus:ring-2 focus:ring-purple-700/15"
        />
        {query && (
          <button
            type="button"
            onClick={() => setQuery('')}
            aria-label="Effacer la recherche"
            className="absolute right-3 top-1/2 -translate-y-1/2 p-1 rounded-full text-slate-400 hover:text-slate-700 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* 1. Barre de tri et compteur */}
      <CatalogSortBar
        totalElements={totalElements}
        loading={loading}
        sortBy={sortBy}
        sortDir={sortDir}
        onSortChange={(sb, sd) => {
          setSortBy(sb);
          setSortDir(sd);
        }}
        onOpenMobileFilter={() => setIsMobileFilterOpen(true)}
        activeFiltersCount={activeFiltersCount}
      />

      {/* 2. Grille principale avec Sidebar filtres */}
      <div className="grid grid-cols-1 lg:grid-cols-4 gap-6 items-start">
        {/* Sidebar desktop */}
        <div className="hidden lg:block lg:col-span-1 sticky top-24 max-h-[calc(100vh-7rem)] overflow-y-auto no-scrollbar">
          <CatalogFilterSidebar
            categories={categories}
            categoryId={categoryId}
            setCategoryId={setCategoryId}
            selectedSubcategory={selectedSubcategory}
            setSelectedSubcategory={setSelectedSubcategory}
            categorySubcategories={categorySubcategories}
            minPrice={minPrice}
            setMinPrice={setMinPrice}
            maxPrice={maxPrice}
            setMaxPrice={setMaxPrice}
            condition={condition}
            setCondition={setCondition}
            selectedSize={selectedSize}
            setSelectedSize={setSelectedSize}
            selectedColor={selectedColor}
            setSelectedColor={setSelectedColor}
            selectedFabric={selectedFabric}
            setSelectedFabric={setSelectedFabric}
            city={city}
            setCity={setCity}
            onResetAll={handleResetAll}
          />
        </div>

        {/* Colonne droite : filtres rapides + tags actifs + grille des articles (3 cols) */}
        <div className="lg:col-span-3 space-y-4">
          <CatalogQuickPills
            under10kOnly={under10kOnly}
            setUnder10kOnly={setUnder10kOnly}
            dakarOnly={dakarOnly}
            setDakarOnly={setDakarOnly}
            topConditionOnly={topConditionOnly}
            setTopConditionOnly={setTopConditionOnly}
          />

          <CatalogActiveFilters
            categoryId={categoryId}
            categories={categories}
            selectedSubcategory={selectedSubcategory}
            minPrice={minPrice}
            maxPrice={maxPrice}
            condition={condition}
            selectedSize={selectedSize}
            selectedColor={selectedColor}
            selectedFabric={selectedFabric}
            city={city}
            query={query}
            onClearFilter={handleClearFilter}
            onResetAll={handleResetAll}
          />

          <CatalogGrid
            products={products}
            loading={loading}
            error={loadError}
            onRetry={() => setReloadNonce((n) => n + 1)}
            onResetFilters={handleResetAll}
            onQuickView={(prod) => setQuickViewProduct(prod)}
          />
        </div>
      </div>

      {/* Modale d'aperçu rapide sans quitter le catalogue */}
      <ProductQuickViewModal
        product={quickViewProduct}
        onClose={() => setQuickViewProduct(null)}
      />

      {/* 5. Tiroir Mobile pour filtres */}
      {isMobileFilterOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Filtres du catalogue"
          className="fixed inset-0 z-50 flex bg-black/60 backdrop-blur-sm lg:hidden"
        >
          <div className="w-5/6 max-w-sm bg-white h-full overflow-y-auto p-4">
            <CatalogFilterSidebar
              categories={categories}
              categoryId={categoryId}
              setCategoryId={setCategoryId}
              selectedSubcategory={selectedSubcategory}
              setSelectedSubcategory={setSelectedSubcategory}
              categorySubcategories={categorySubcategories}
              minPrice={minPrice}
              setMinPrice={setMinPrice}
              maxPrice={maxPrice}
              setMaxPrice={setMaxPrice}
              condition={condition}
              setCondition={setCondition}
              selectedSize={selectedSize}
              setSelectedSize={setSelectedSize}
              selectedColor={selectedColor}
              setSelectedColor={setSelectedColor}
              selectedFabric={selectedFabric}
              setSelectedFabric={setSelectedFabric}
              city={city}
              setCity={setCity}
              onResetAll={handleResetAll}
              isMobileDrawer={true}
              onCloseMobileDrawer={() => setIsMobileFilterOpen(false)}
            />
          </div>
          <div
            className="flex-1"
            onClick={() => setIsMobileFilterOpen(false)}
          />
        </div>
      )}
    </div>
  );
};

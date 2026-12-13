/**
 * Page Foire Aux Questions (FAQ) ReVibe FliP
 * 
 * Répertoire structuré des questions fréquemment posées :
 *  * - Questions sur le séquestre bancaire et la protection des fonds acheteurs
 *  * - Questions sur les retraits Mobile Money et délais pour les vendeurs
 *  * - Questions sur les livraisons, retours et résolution des litiges
 */

import React, { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { contentApi } from '../services/api';
import { FaqItem, HelpTextsMap } from '../types';
import {
  HelpCircle,
  Search,
  ChevronDown,
  MessageSquare,
  Sparkles,
  ShieldCheck,
  Package,
  AlertTriangle,
  ArrowRight,
  RefreshCw,
} from 'lucide-react';

export const FaqPage: React.FC = () => {
  const [faqItems, setFaqItems] = useState<FaqItem[]>([]);
  const [helpTexts, setHelpTexts] = useState<HelpTextsMap>({});
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<string>('TOUTES');
  const [expandedIds, setExpandedIds] = useState<Record<number, boolean>>({});

  const loadFaq = () => {
    setLoading(true);
    setLoadError(null);
    Promise.allSettled([contentApi.getFaq(), contentApi.getHelpTexts()])
      .then(([faqResult, textsResult]) => {
        if (faqResult.status === 'fulfilled' && faqResult.value.data?.data) {
          const items = faqResult.value.data.data;
          setFaqItems(items);
          if (items.length > 0) {
            setExpandedIds({
              [items[0].id]: true,
              ...(items[1] ? { [items[1].id]: true } : {}),
            });
          }
        } else if (faqResult.status === 'rejected') {
          setLoadError('Impossible de charger la FAQ pour le moment. Vérifiez votre connexion et réessayez.');
        }
        if (textsResult.status === 'fulfilled' && textsResult.value.data?.data) {
          setHelpTexts(textsResult.value.data.data);
        }
      })
      .catch(() => {
        setLoadError('Impossible de charger la FAQ pour le moment. Vérifiez votre connexion et réessayez.');
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    loadFaq();
  }, []);

  const toggleAccordion = (id: number) => {
    setExpandedIds((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const categories = [
    'TOUTES',
    ...Array.from(new Set(faqItems.map((item) => item.category))).filter(Boolean),
  ];

  const filteredItems = faqItems.filter((item) => {
    const matchesCategory =
      selectedCategory === 'TOUTES' || item.category === selectedCategory;
    const matchesSearch =
      searchQuery.trim() === '' ||
      item.question.toLowerCase().includes(searchQuery.toLowerCase()) ||
      item.answer.toLowerCase().includes(searchQuery.toLowerCase());
    return matchesCategory && matchesSearch;
  });

  const heroTitle = helpTexts['help.faq.hero']?.title || 'Foire Aux Questions (FAQ)';
  const heroBody =
    helpTexts['help.faq.hero']?.body ||
    'Retrouvez ici les réponses aux questions les plus fréquentes sur le fonctionnement des commandes, du paiement sécurisé, de la livraison et des litiges sur ReVibe FliP.';
  const emptyTitle = helpTexts['help.faq.empty']?.title || 'Aucune réponse trouvée';
  const emptyBody =
    helpTexts['help.faq.empty']?.body ||
    'Essayez un autre terme de recherche ou contactez directement notre support.';
  const ctaTitle = helpTexts['help.faq.cta']?.title || "Vous n'avez pas trouvé votre réponse ?";
  const ctaBody =
    helpTexts['help.faq.cta']?.body ||
    'Notre équipe de support basée à Dakar vous répond sous 24h.';

  return (
    <div className="min-h-screen bg-slate-50/70 py-12 px-4 sm:px-6 lg:px-8 font-sans">
      <div className="max-w-4xl mx-auto space-y-10">

        {/* HERO SECTION */}
        <div className="text-center space-y-4 max-w-2xl mx-auto">
          <div className="inline-flex items-center gap-2 px-4 py-1.5 rounded-full bg-purple-100 text-purple-800 text-xs font-black uppercase tracking-wider">
            <HelpCircle className="w-3.5 h-3.5 text-purple-700" />
            <span>Centre d'Aide</span>
          </div>
          <h1 className="text-3xl sm:text-4xl font-black text-gray-900 tracking-tight">
            {heroTitle}
          </h1>
          <p className="text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-line">
            {heroBody}
          </p>

          {/* BARRE DE RECHERCHE */}
          <div className="pt-2">
            <div className="relative max-w-lg mx-auto">
              <Search className="w-4 h-4 text-gray-400 absolute left-4 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Rechercher une question (séquestre, livraison, litige...)"
                className="w-full pl-11 pr-4 py-3 bg-white rounded-2xl border border-gray-200 focus:outline-none focus:border-purple-600 text-xs shadow-xs"
              />
            </div>
          </div>
        </div>

        {/* FILTRES PAR CATÉGORIES */}
        <div className="flex items-center justify-center gap-2 flex-wrap">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setSelectedCategory(cat)}
              className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                selectedCategory === cat
                  ? 'bg-purple-700 text-white shadow-xs'
                  : 'bg-white border border-gray-200 text-gray-600 hover:bg-gray-50'
              }`}
            >
              {cat === 'TOUTES' ? 'Toutes les questions' : cat}
            </button>
          ))}
        </div>

        {/* ACCORDÉONS FAQ */}
        {loading ? (
          <div className="py-16 text-center space-y-3">
            <div className="w-8 h-8 border-3 border-purple-600 border-t-transparent rounded-full animate-spin mx-auto" />
            <p className="text-xs text-gray-400 font-bold">Chargement des questions fréquentes...</p>
          </div>
        ) : loadError ? (
          <div
            role="alert"
            className="bg-white rounded-3xl p-10 border border-rose-100 text-center space-y-3"
          >
            <AlertTriangle className="w-10 h-10 text-rose-500 mx-auto" />
            <h3 className="text-sm font-black text-gray-900">Erreur de chargement</h3>
            <p className="text-xs text-gray-500">{loadError}</p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              <button
                type="button"
                onClick={loadFaq}
                className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-2xl bg-purple-700 text-white text-xs font-bold hover:bg-purple-800 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Réessayer</span>
              </button>
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gray-100 text-gray-800 text-xs font-bold hover:bg-gray-200"
              >
                <span>Contacter le support</span>
              </Link>
            </div>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="bg-white rounded-3xl p-10 border border-gray-150 text-center space-y-3">
            <HelpCircle className="w-10 h-10 text-gray-300 mx-auto" />
            <h3 className="text-sm font-black text-gray-800">{emptyTitle}</h3>
            <p className="text-xs text-gray-500 whitespace-pre-line">{emptyBody}</p>
            <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
              {(searchQuery.trim() !== '' || selectedCategory !== 'TOUTES') && (
                <button
                  type="button"
                  onClick={() => {
                    setSearchQuery('');
                    setSelectedCategory('TOUTES');
                  }}
                  className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-gray-100 text-gray-800 text-xs font-bold hover:bg-gray-200 cursor-pointer"
                >
                  <span>Réinitialiser la recherche</span>
                </button>
              )}
              <Link
                to="/contact"
                className="inline-flex items-center gap-2 px-5 py-2.5 rounded-2xl bg-purple-700 text-white text-xs font-bold hover:bg-purple-800"
              >
                <span>Poser ma question au support</span>
              </Link>
            </div>
          </div>
        ) : (
          <div className="space-y-3">
            {filteredItems.map((item) => {
              const isOpen = !!expandedIds[item.id];
              return (
                <div
                  key={item.id}
                  className="bg-white rounded-2xl border border-gray-150 shadow-2xs overflow-hidden transition-all hover:border-purple-200"
                >
                  <button
                    onClick={() => toggleAccordion(item.id)}
                    className="w-full p-5 text-left flex items-center justify-between gap-4 focus:outline-none focus:bg-purple-50/30"
                    aria-expanded={isOpen}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="px-2.5 py-1 rounded-lg bg-purple-50 text-purple-700 text-[10px] font-black uppercase shrink-0">
                        {item.category}
                      </span>
                      <span className="font-bold text-xs sm:text-sm text-gray-900 leading-snug">
                        {item.question}
                      </span>
                    </div>
                    <ChevronDown
                      className={`w-4 h-4 text-gray-400 shrink-0 transition-transform duration-200 ${
                        isOpen ? 'rotate-180 text-purple-700' : ''
                      }`}
                    />
                  </button>

                  {isOpen && (
                    <div className="px-5 pb-5 pt-1 text-xs text-gray-600 leading-relaxed border-t border-gray-100 bg-slate-50/50">
                      {item.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}

        {/* BLOC BESOIN D'AIDE */}
        <div className="bg-gradient-to-r from-purple-900 to-indigo-950 rounded-3xl p-6 sm:p-8 text-white flex flex-col sm:flex-row items-center justify-between gap-6 shadow-md">
          <div className="space-y-1 text-center sm:text-left">
            <h3 className="text-base font-black">{ctaTitle}</h3>
            <p className="text-xs text-purple-200 whitespace-pre-line">{ctaBody}</p>
          </div>
          <Link
            to="/contact"
            className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-white text-purple-900 text-xs font-black hover:bg-purple-50 transition-all shadow-sm shrink-0"
          >
            <span>Envoyer un message au support</span>
            <ArrowRight className="w-4 h-4" />
          </Link>
        </div>

      </div>
    </div>
  );
};

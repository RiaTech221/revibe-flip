/**
 * Page Détail d'un Produit ReVibe FliP
 * 
 * Fiche descriptive complète d'une annonce d'article en vente :
 *  * - Galerie photos haute résolution avec zoom
 *  * - Caractéristiques techniques, état, taille, marque et localisation
 *  * - Bloc d'achat direct avec protection séquestre, bouton de négociation/offre et chat
 */

import React, { useState, useEffect, useRef } from 'react';
import { useParams, useNavigate, Link } from 'react-router-dom';
import { productApi, chatApi, reportApi, orderApi, contactUnlockApi } from '../services/api';
import { ContactUnlockStatus, Order, Product, ReportReason } from '../types';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { useToast } from '../context/ToastContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { featureBlocked } from '../utils/platformStatus';
import { EscrowShield } from '../components/EscrowShield';
import { Modal } from '../components/common/Modal';
import { SellerPhoneUnlockModal } from '../components/common/SellerPhoneUnlockModal';
import { formatImageUrl } from '../utils/imageUrl';
import { getProductDiscountPercent } from '../utils/catalogSearchHelpers';
import {
  ShieldCheck,
  MapPin,
  Star,
  Truck,
  MessageSquare,
  ShoppingBag,
  CreditCard,
  Flag,
  Share2,
  ChevronLeft,
  ChevronRight,
  AlertCircle,
  Sparkles,
  RefreshCw,
  Clock,
  CheckCircle2,
  Phone,
  Lock,
  Copy,
  Check,
} from 'lucide-react';

export const ProductDetailPage: React.FC = () => {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const { user, isAuthenticated } = useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const messagingDisabled = featureBlocked(platformStatus, 'MESSAGING');
  const paymentDisabled = featureBlocked(platformStatus, 'PAYMENT');
  const { addToCart } = useCart();
  const { showToast } = useToast();

  const [product, setProduct] = useState<Product | null>(null);
  const [myPendingOrder, setMyPendingOrder] = useState<Order | null>(null);
  const [activeImageIndex, setActiveImageIndex] = useState(0);
  const mobileGalleryRef = useRef<HTMLDivElement | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadNonce, setReloadNonce] = useState(0);

  // Chat initiation state
  const [chatLoading, setChatLoading] = useState(false);

  // Report modal state
  const [isReportModalOpen, setIsReportModalOpen] = useState(false);
  const [reportReason, setReportReason] = useState<ReportReason>('MISLEADING_LISTING');
  const [reportDetails, setReportDetails] = useState('');
  const [reportSuccess, setReportSuccess] = useState(false);

  // Seller phone unlock state (500 FCFA paywall)
  const [contactUnlockStatus, setContactUnlockStatus] = useState<ContactUnlockStatus | null>(null);
  const [isUnlockModalOpen, setIsUnlockModalOpen] = useState(false);
  const [copiedSellerPhone, setCopiedSellerPhone] = useState(false);

  useEffect(() => {
    if (!id) return;
    setLoading(true);
    setError(null);

    const numId = Number(id);

    productApi.getById(numId)
      .then((res) => {
        if (res.data && res.data.data) {
          setProduct(res.data.data);
        } else {
          setError('Article introuvable ou indisponible.');
        }
      })
      .catch(() => {
        setError('Impossible de charger cet article. Vérifiez votre connexion et réessayez.');
      })
      .finally(() => setLoading(false));
  }, [id, reloadNonce]);

  useEffect(() => {
    if (!isAuthenticated || !product || product.status !== 'RESERVED') {
      setMyPendingOrder(null);
      return;
    }
    let cancelled = false;
    orderApi
      .getMyPurchases()
      .then((res) => {
        if (cancelled) return;
        const orders = res.data?.data || [];
        const match = orders.find((o) => {
          const matchesProduct =
            o.productId === product.id ||
            (Array.isArray(o.items) && o.items.some((it) => it.productId === product.id));
          const isPendingPaymentCheck =
            o.payment?.status === 'PENDING_VERIFICATION' ||
            o.payment?.status === 'FUNDS_VERIFIED';
          return matchesProduct && isPendingPaymentCheck;
        });
        setMyPendingOrder(match || null);
      })
      .catch(() => {
        if (!cancelled) setMyPendingOrder(null);
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, product]);

  useEffect(() => {
    const sellerId = product?.seller?.id;
    if (!isAuthenticated || !sellerId || user?.id === sellerId) {
      setContactUnlockStatus(null);
      return;
    }
    let cancelled = false;
    contactUnlockApi
      .getSellerStatus(sellerId)
      .then((res) => {
        if (!cancelled && res.data?.data) {
          setContactUnlockStatus(res.data.data);
        }
      })
      .catch(() => {
        // Ignore silent status check failure
      });
    return () => {
      cancelled = true;
    };
  }, [isAuthenticated, product?.seller?.id, user?.id]);

  const unlockFeeAmount = contactUnlockStatus?.feeAmount ?? platformStatus.sellerPhoneUnlockFee ?? 500;
  const formattedUnlockFee = `${new Intl.NumberFormat('fr-FR').format(unlockFeeAmount)} FCFA`;

  const handleOpenPhoneUnlock = () => {
    if (!product) return;
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`);
      return;
    }
    setIsUnlockModalOpen(true);
  };

  const handleCopySellerPhone = async (phoneValue: string) => {
    try {
      await navigator.clipboard.writeText(phoneValue);
      setCopiedSellerPhone(true);
      window.setTimeout(() => setCopiedSellerPhone(false), 2000);
    } catch {
      showToast('Copie impossible sur ce navigateur.', 'warning');
    }
  };

  const formatPrice = (amount: number) => {
    return new Intl.NumberFormat('fr-FR').format(amount) + ' FCFA';
  };

  const handleBuyNow = () => {
    if (!product) return;
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(`/checkout/${product.id}`)}`);
      return;
    }
    navigate(`/checkout/${product.id}`);
  };

  const handleContactSeller = async () => {
    if (!product) return;
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`);
      return;
    }

    setChatLoading(true);
    try {
      const res = await chatApi.startConversation({
        productId: product.id,
        initialMessage: 'Je suis intéressé',
      });
      navigate(`/messages?conversationId=${res.data.data.id}`);
    } catch (err) {
      console.error('Erreur démarrage conversation, redirection avec contexte produit', err);
      navigate(`/messages?productId=${product.id}`);
    } finally {
      setChatLoading(false);
    }
  };

  const handleMobileGalleryScroll = () => {
    const el = mobileGalleryRef.current;
    if (!el || el.clientWidth === 0) return;
    const idx = Math.round(el.scrollLeft / el.clientWidth);
    if (idx !== activeImageIndex) setActiveImageIndex(idx);
  };

  const scrollMobileGalleryTo = (idx: number) => {
    const el = mobileGalleryRef.current;
    if (!el) return;
    el.scrollTo({ left: idx * el.clientWidth, behavior: 'smooth' });
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!product) return;
    if (!isAuthenticated) {
      navigate(`/login?redirect=${encodeURIComponent(`/product/${product.id}`)}`);
      return;
    }

    try {
      await reportApi.create({
        reportedProductId: product.id,
        reportedUserId: product.seller?.id,
        reason: reportReason,
        details: reportDetails,
      });
      setReportSuccess(true);
      setTimeout(() => {
        setIsReportModalOpen(false);
        setReportSuccess(false);
        setReportDetails('');
      }, 2000);
    } catch (err: any) {
      showToast(
        err?.response?.data?.message || "Erreur lors de l'envoi du signalement.",
        'danger'
      );
    }
  };

  if (loading) {
    return (
      <div
        aria-label="Chargement de la fiche produit"
        className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-8"
      >
        <div className="h-7 w-40 bg-slate-200/80 rounded-full mb-6 motion-safe:animate-pulse" />
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-7 space-y-4">
            <div className="aspect-[4/5] sm:aspect-square rounded-3xl bg-slate-200/70 motion-safe:animate-pulse" />
            <div className="flex gap-3">
              {[1, 2, 3, 4].map((i) => (
                <div
                  key={i}
                  className="w-20 h-20 rounded-2xl bg-slate-200/70 motion-safe:animate-pulse shrink-0"
                />
              ))}
            </div>
          </div>
          <div className="lg:col-span-5 space-y-4">
            <div className="bg-white rounded-3xl p-6 border border-slate-100 space-y-4">
              <div className="h-8 w-44 bg-slate-200/80 rounded-xl motion-safe:animate-pulse" />
              <div className="h-6 w-3/4 bg-slate-200/70 rounded-xl motion-safe:animate-pulse" />
              <div className="grid grid-cols-2 gap-3 pt-2">
                <div className="h-12 bg-purple-100 rounded-2xl motion-safe:animate-pulse" />
                <div className="h-12 bg-slate-100 rounded-2xl motion-safe:animate-pulse" />
              </div>
              <div className="h-11 bg-slate-100 rounded-2xl motion-safe:animate-pulse" />
              <div className="grid grid-cols-2 gap-3 pt-2">
                {[1, 2, 3, 4].map((i) => (
                  <div key={i} className="h-14 bg-slate-100 rounded-xl motion-safe:animate-pulse" />
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  }

  if (error || !product) {
    return (
      <div role="alert" className="max-w-xl mx-auto px-4 py-16 text-center space-y-4">
        <AlertCircle className="w-12 h-12 text-rose-500 mx-auto" />
        <h2 className="text-lg font-bold text-gray-900">{error || 'Article non trouvé'}</h2>
        <p className="text-xs text-gray-500">
          Vous pouvez réessayer le chargement ou revenir explorer le catalogue.
        </p>
        <div className="flex flex-wrap items-center justify-center gap-3 pt-1">
          <button
            type="button"
            onClick={() => setReloadNonce((n) => n + 1)}
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-white hover:bg-gray-50 border border-gray-200 text-gray-800 font-bold text-xs rounded-xl cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" />
            <span>Réessayer</span>
          </button>
          <Link
            to="/catalog"
            className="inline-flex items-center gap-1.5 px-5 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl"
          >
            <span>Retourner au catalogue</span>
          </Link>
        </div>
      </div>
    );
  }

  const isOwner = user?.id === product.seller?.id;
  const isSold = product.status === 'SOLD';
  const isReserved = product.status === 'RESERVED';
  const isUnavailable = isSold || isReserved || product.status === 'INACTIVE';
  const validationFee = Math.round(product.price * 0.01);
  const images = product.images && product.images.length > 0 ? product.images : ['/placeholder-product.svg'];
  const discount = getProductDiscountPercent(product.price, product.originalPrice);

  return (
    <div className="max-w-[1440px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 pb-24 lg:pb-8">
      {/* ============ MOBILE : fiche identique à ProductDetailScreen natif ============ */}
      <div className="sm:hidden -mx-4">
        {/* Galerie plein cadre, défilable au doigt */}
        <div className="relative w-full bg-slate-100 aspect-[10/9]">
          <div
            ref={mobileGalleryRef}
            onScroll={handleMobileGalleryScroll}
            className="flex h-full overflow-x-auto snap-x snap-mandatory scrollbar-none"
          >
            {images.map((img, idx) => (
              <img
                key={idx}
                src={formatImageUrl(img)}
                alt={product.title}
                draggable={false}
                className="w-full h-full object-cover shrink-0 snap-center"
              />
            ))}
          </div>

          {(isSold || isReserved) && (
            <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center">
              <span className="bg-purple-700 text-white font-black text-lg uppercase tracking-widest px-6 py-2.5 rounded-2xl shadow-2xl transform -rotate-6">
                {isSold ? 'Article Vendu' : 'Article Réservé'}
              </span>
            </div>
          )}

          {images.length > 1 && (
            <span className="absolute right-3.5 bottom-3.5 bg-slate-900/70 text-white text-xs font-bold rounded-lg px-2.5 py-1.5">
              {activeImageIndex + 1}/{images.length}
            </span>
          )}
        </div>

        {/* Miniatures */}
        {images.length > 1 && (
          <div className="flex gap-2.5 overflow-x-auto px-4 py-3 scrollbar-none">
            {images.map((img, idx) => (
              <button
                key={idx}
                type="button"
                onClick={() => scrollMobileGalleryTo(idx)}
                aria-label={`Afficher la photo ${idx + 1}`}
                className={`w-[62px] h-[62px] rounded-[10px] overflow-hidden shrink-0 border-2 transition-all ${
                  idx === activeImageIndex ? 'border-purple-700 opacity-100' : 'border-slate-200 opacity-70'
                }`}
              >
                <img src={formatImageUrl(img)} alt="" loading="lazy" className="w-full h-full object-cover" />
              </button>
            ))}
          </div>
        )}

        {/* Contenu */}
        <div className="px-4 pb-28 space-y-4">
          {!isOwner && !isUnavailable && (paymentDisabled || messagingDisabled) && (
            <div
              role="status"
              className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span>
                {paymentDisabled && messagingDisabled
                  ? 'Les paiements et la messagerie sont temporairement indisponibles.'
                  : paymentDisabled
                    ? 'Les paiements sont temporairement indisponibles. Veuillez réessayer plus tard.'
                    : 'La messagerie est temporairement indisponible. Vous pouvez consulter l’article normalement.'}
              </span>
            </div>
          )}

          {/* Prix + badge séquestre */}
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="text-2xl font-extrabold text-slate-900">
                  {formatPrice(product.price)}
                </span>
                {discount && (
                  <span className="bg-rose-600 text-white text-[11px] font-extrabold rounded-lg px-2 py-0.5">
                    -{discount} %
                  </span>
                )}
              </div>
              {product.originalPrice && product.originalPrice > product.price && (
                <span className="text-[13px] text-slate-400 line-through mt-0.5 block">
                  {formatPrice(product.originalPrice)}
                </span>
              )}
            </div>
            <span className="inline-flex items-center gap-1 bg-purple-50 text-purple-700 text-[11px] font-bold rounded-lg px-2 py-1 shrink-0">
              <ShieldCheck className="w-3.5 h-3.5" />
              Paiement protégé 1%
            </span>
          </div>

          {isUnavailable && (
            <div className="bg-red-50 border border-red-600 rounded-xl p-3">
              <p className="text-[13px] font-semibold text-red-600">
                {isSold
                  ? 'Cet article est vendu — il ne peut plus être acheté.'
                  : isReserved
                    ? 'Cet article est réservé — il ne peut plus être acheté.'
                    : 'Cet article est indisponible — il ne peut plus être acheté.'}
              </p>
            </div>
          )}

          <h1 className="text-xl font-bold text-slate-900 leading-snug">
            {product.title}
          </h1>

          {/* Tags : marque, taille, état */}
          <div className="flex flex-wrap gap-2">
            {product.brand && (
              <span className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600">
                {product.brand}
              </span>
            )}
            {product.size && (
              <span className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600">
                Taille {product.size}
              </span>
            )}
            <span className="bg-white border border-slate-200 rounded-lg px-3 py-1.5 text-xs font-semibold text-slate-600">
              {product.conditionLabel}
            </span>
          </div>

          {/* Vendeur + localisation */}
          <div className="flex items-center gap-3 bg-white border border-slate-200 rounded-xl p-3">
            <div className="w-10 h-10 rounded-full bg-purple-700 text-white flex items-center justify-center text-base font-bold shrink-0">
              {product.seller?.fullName?.[0]?.toUpperCase() || 'V'}
            </div>
            <div className="flex-1 min-w-0">
              <p className="text-sm font-semibold text-slate-900 truncate">
                {product.seller?.fullName || 'Vendeur vérifié ReVibe'}
              </p>
              <div className="flex items-center gap-2 mt-0.5 text-xs">
                <span className="inline-flex items-center gap-1 text-amber-500 font-bold">
                  <Star className="w-3 h-3 fill-amber-400 text-amber-400" />
                  {(product.seller?.reviewCount || 0) > 0 && product.seller?.rating
                    ? product.seller.rating.toFixed(1)
                    : 'Nouveau'}
                  <span className="text-slate-400 font-normal">({product.seller?.reviewCount || 0} avis)</span>
                </span>
                <span className="text-slate-300">•</span>
                <span className="flex items-center gap-1 text-slate-500 truncate">
                  <MapPin className="w-3 h-3 shrink-0" />
                  <span className="truncate">{product.locationCity || 'Dakar, Sénégal'}</span>
                </span>
              </div>
            </div>
            {!isOwner && (
              <button
                type="button"
                onClick={() => {
                  if (!isAuthenticated) {
                    navigate(`/login?redirect=/product/${product.id}`);
                    return;
                  }
                  setIsReportModalOpen(true);
                }}
                className="p-2 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 transition-colors shrink-0 cursor-pointer"
                title="Signaler cette annonce"
                aria-label="Signaler cette annonce"
              >
                <Flag className="w-4 h-4" />
              </button>
            )}
          </div>

          {/* Description */}
          <div>
            <h2 className="text-base font-bold text-slate-900 mb-1.5">Description</h2>
            <p className="text-sm text-slate-600 leading-relaxed whitespace-pre-line">
              {product.description || 'Aucune description fournie.'}
            </p>
          </div>

          {/* État détaillé : défauts & mesures */}
          <div className="bg-white border border-slate-200 rounded-xl p-3.5 space-y-3">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-1.5">
              <Sparkles className="w-4 h-4 text-purple-700" />
              <span>État détaillé de l'article</span>
            </h3>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-purple-800 block mb-1">
                Défauts éventuels
              </span>
              <p className="text-xs text-slate-700 font-medium">
                {product.defects && product.defects.trim().length > 0
                  ? product.defects
                  : 'Aucun défaut signalé par le vendeur'}
              </p>
            </div>
            <div>
              <span className="text-[10px] font-black uppercase tracking-wider text-slate-600 block mb-1">
                Mesures
              </span>
              <p className="text-xs text-slate-700 font-medium">
                {product.measurements && product.measurements.trim().length > 0
                  ? product.measurements
                  : 'Non spécifiées (consultez le vendeur en discussion)'}
              </p>
            </div>
          </div>

          {/* Carte garantie séquestre */}
          <div className="flex items-start gap-2.5 bg-purple-50 border border-purple-200 rounded-xl p-3.5">
            <ShieldCheck className="w-5 h-5 text-purple-700 shrink-0 mt-0.5" />
            <div>
              <p className="text-[13px] font-bold text-purple-700 mb-0.5">
                Achetez l'esprit tranquille
              </p>
              <p className="text-xs leading-relaxed text-purple-700/80">
                Votre paiement est conservé par ReVibe FliP jusqu'à la confirmation de réception. Le vendeur n'est payé que lorsque vous validez votre article.
              </p>
            </div>
          </div>

          {isOwner && (
            <div className="p-3.5 bg-purple-50 border border-purple-200 rounded-xl text-center">
              <p className="text-xs font-bold text-purple-800">Ceci est votre annonce</p>
            </div>
          )}
        </div>
      </div>

      {/* ============ DESKTOP / TABLETTE : layout existant ============ */}
      <div className="hidden sm:block">
      {/* Navigation retour & Catégorie moderne */}
      <div className="mb-6 flex items-center justify-between gap-4">
        <button
          onClick={() => navigate('/catalog')}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white hover:bg-gray-100 border border-gray-200 text-xs font-bold text-gray-700 transition-all shadow-2xs hover:border-purple-300 cursor-pointer"
        >
          <ChevronLeft className="w-3.5 h-3.5 text-purple-700" />
          <span>Retour</span>
        </button>

        <div className="flex items-center gap-2 text-xs">
          <Link
            to="/catalog"
            className="text-gray-500 hover:text-purple-700 font-medium transition-colors"
          >
            Catégories
          </Link>
          <span className="text-gray-300">›</span>
          <Link
            to={`/catalog?categoryId=${product.categoryId}`}
            className="px-2.5 py-0.5 rounded-full bg-purple-50 hover:bg-purple-100 text-purple-700 font-bold border border-purple-100 transition-colors"
          >
            {product.categoryName || 'Articles'}
          </Link>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10">
        {/* LEFT: IMAGE GALLERY (7 cols) */}
        <div className="lg:col-span-7 space-y-4">
          <div className="relative aspect-[4/5] sm:aspect-square bg-slate-100 rounded-3xl overflow-hidden border border-slate-100 shadow-sm">
            <img
              src={formatImageUrl(images[activeImageIndex])}
              alt={product.title}
              decoding="async"
              className="w-full h-full object-cover"
            />

            {/* Sold / Reserved overlay */}
            {(isSold || isReserved) && (
              <div className="absolute inset-0 bg-black/60 backdrop-blur-[2px] flex items-center justify-center">
                <span className="bg-purple-700 text-white font-black text-xl uppercase tracking-widest px-8 py-3 rounded-2xl shadow-2xl transform -rotate-6">
                  {isSold ? 'Article Vendu' : 'Article Réservé'}
                </span>
              </div>
            )}

            {/* Navigation arrows if multiple images */}
            {images.length > 1 && (
              <>
                <button
                  onClick={() => setActiveImageIndex((prev) => (prev === 0 ? images.length - 1 : prev - 1))}
                  className="absolute left-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-md backdrop-blur-sm transition-transform active:scale-95"
                >
                  <ChevronLeft className="w-5 h-5" />
                </button>
                <button
                  onClick={() => setActiveImageIndex((prev) => (prev === images.length - 1 ? 0 : prev + 1))}
                  className="absolute right-4 top-1/2 -translate-y-1/2 p-2.5 rounded-full bg-white/90 hover:bg-white text-slate-800 shadow-md backdrop-blur-sm transition-transform active:scale-95"
                >
                  <ChevronRight className="w-5 h-5" />
                </button>
              </>
            )}

            {/* Condition tag */}
            <span className="absolute top-4 left-4 bg-slate-900/90 backdrop-blur-md text-white font-bold text-xs px-3.5 py-1.5 rounded-full shadow-sm">
              {product.conditionLabel}
            </span>
          </div>

          {/* Thumbnails */}
          {images.length > 1 && (
            <div className="flex gap-3 overflow-x-auto pb-2 scrollbar-none">
              {images.map((img, idx) => (
                <button
                  key={idx}
                  onClick={() => setActiveImageIndex(idx)}
                  className={`w-20 h-20 rounded-2xl overflow-hidden shrink-0 border-2 transition-all ${
                    idx === activeImageIndex ? 'border-purple-700 shadow-sm scale-105' : 'border-slate-200 opacity-70 hover:opacity-100'
                  }`}
                >
                  <img src={formatImageUrl(img)} alt="" loading="lazy" className="w-full h-full object-cover" />
                </button>
              ))}
            </div>
          )}
        </div>

        {/* RIGHT: DETAILS & ACTIONS (5 cols) */}
        <div className="lg:col-span-5 space-y-6">
          {/* Price & Title Card */}
          <div className="bg-white rounded-3xl p-6 border border-slate-100 shadow-sm space-y-4">
            <div>
              <div className="flex items-baseline justify-between">
                <h1 className="text-2xl sm:text-3xl font-black text-purple-700">
                  {formatPrice(product.price)}
                </h1>
                {product.originalPrice && (
                  <span className="text-sm text-slate-400 line-through font-semibold">
                    {formatPrice(product.originalPrice)}
                  </span>
                )}
              </div>
            </div>

            <h2 className="text-lg font-bold text-slate-800 leading-snug">
              {product.title}
            </h2>

            {/* CTAs placés au-dessus du pli (immédiatement visibles sans défiler) */}
            <div className="space-y-2.5 pt-1">
              {!isOwner && !isUnavailable && (paymentDisabled || messagingDisabled) && (
                <div
                  role="status"
                  className="p-3 rounded-2xl bg-amber-50 border border-amber-200 text-amber-900 text-xs font-semibold flex items-start gap-2"
                >
                  <AlertCircle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                  <span>
                    {paymentDisabled && messagingDisabled
                      ? 'Les paiements et la messagerie sont temporairement indisponibles.'
                      : paymentDisabled
                        ? 'Les paiements sont temporairement indisponibles. Veuillez réessayer plus tard.'
                        : 'La messagerie est temporairement indisponible. Vous pouvez consulter l’article normalement.'}
                  </span>
                </div>
              )}
              {!isOwner && !isUnavailable && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <button
                      type="button"
                      onClick={handleBuyNow}
                      disabled={paymentDisabled}
                      className="w-full py-3.5 bg-purple-700 hover:bg-purple-800 text-white font-extrabold text-xs rounded-2xl shadow-md shadow-purple-700/20 transition-all transform active:scale-98 flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <CreditCard className="w-4 h-4" />
                      <span>
                        {paymentDisabled
                          ? 'Paiements temporairement indisponibles'
                          : `Acheter (${formatPrice(product.price)})`}
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={handleContactSeller}
                      disabled={messagingDisabled || chatLoading}
                      className="w-full py-3.5 bg-white hover:bg-gray-50 text-gray-800 border border-gray-200 font-bold text-xs rounded-2xl transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
                    >
                      <MessageSquare className="w-4 h-4 text-purple-700" />
                      <span>
                        {messagingDisabled
                          ? 'Messagerie temporairement indisponible'
                          : chatLoading
                            ? 'Ouverture...'
                            : 'Discuter avec le vendeur'}
                      </span>
                    </button>
                  </div>

                  <button
                    type="button"
                    onClick={() => product && addToCart(product)}
                    className="w-full py-2.5 bg-purple-50 hover:bg-purple-100 text-purple-700 border border-purple-200 font-extrabold text-xs rounded-2xl shadow-xs transition-all transform active:scale-98 flex items-center justify-center gap-2 cursor-pointer"
                  >
                    <ShoppingBag className="w-4 h-4 text-purple-700" />
                    <span>Ajouter au panier</span>
                  </button>
                </>
              )}

              {isSold && (
                <div className="p-4 bg-slate-100 rounded-2xl text-center">
                  <p className="text-xs font-bold text-slate-600 uppercase tracking-wider">
                    Cet article a déjà été vendu
                  </p>
                </div>
              )}

              {isReserved && (
                myPendingOrder ? (
                  <div className="p-4 bg-cyan-50 border border-cyan-200 rounded-2xl space-y-2.5 text-left">
                    <div className="flex items-center gap-2 text-cyan-900">
                      <Clock className="w-4 h-4 text-cyan-700 shrink-0" />
                      <p className="text-xs font-black">
                        Vous avez payé cet article — Vérification en cours
                      </p>
                    </div>
                    <p className="text-[11px] text-cyan-900/90 leading-relaxed">
                      Notre équipe financière vérifie actuellement votre transaction Wave
                      {myPendingOrder.payment?.waveTransactionReference
                        ? ` (réf. ${myPendingOrder.payment.waveTransactionReference})`
                        : ''}
                      . Cela peut prendre quelques minutes. Dès que la vérification sera terminée, vous recevrez une notification et pourrez suivre votre commande.
                    </p>
                    <div className="flex items-center gap-2 text-[10px] font-bold text-cyan-800">
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800">
                        <CheckCircle2 className="w-3 h-3" /> Paiement envoyé
                      </span>
                      <span>→</span>
                      <span className="px-2 py-0.5 rounded-full bg-cyan-100 text-cyan-900">
                        Vérification équipe
                      </span>
                      <span>→</span>
                      <span className="px-2 py-0.5 rounded-full bg-white text-slate-500 border border-slate-200">
                        Suivi commande
                      </span>
                    </div>
                    <Link
                      to={`/orders/${myPendingOrder.id}`}
                      className="inline-flex items-center justify-center gap-2 w-full py-2.5 px-4 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black transition-colors"
                    >
                      <span>Voir le statut de ma commande {myPendingOrder.orderNumber}</span>
                    </Link>
                  </div>
                ) : (
                  <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl text-center">
                    <p className="text-xs font-bold text-amber-800 uppercase tracking-wider">
                      Article actuellement réservé
                    </p>
                  </div>
                )
              )}

              {isOwner && (
                <div className="p-4 bg-purple-50 border border-purple-200 rounded-2xl text-center">
                  <p className="text-xs font-bold text-purple-800">
                    Ceci est votre annonce
                  </p>
                </div>
              )}
            </div>

            {/* Attribute Badges */}
            <div className="grid grid-cols-2 gap-3 text-xs pt-2 border-t border-slate-100">
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Catégorie</span>
                <span className="font-bold text-slate-800">{product.categoryName}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Taille</span>
                <span className="font-bold text-slate-800">{product.size || 'Taille unique'}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Marque</span>
                <span className="font-bold text-slate-800">{product.brand || 'Artisanal'}</span>
              </div>
              <div className="p-3 bg-slate-50 rounded-xl border border-slate-100">
                <span className="text-slate-400 block text-[10px] font-bold uppercase">Localisation</span>
                <span className="font-bold text-slate-800 flex items-center gap-1">
                  <MapPin className="w-3 h-3 text-slate-400" />
                  {product.locationCity || 'Dakar'}
                </span>
              </div>
            </div>
          </div>

          {/* Seller Card */}
          <div className="bg-white rounded-3xl p-5 border border-gray-100 shadow-sm">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <img
                  src={product.seller?.profilePicture ? formatImageUrl(product.seller.profilePicture) : `https://ui-avatars.com/api/?name=${encodeURIComponent(product.seller?.fullName || 'Vendeur')}&background=9333ea&color=fff`}
                  alt={product.seller?.fullName}
                  className="w-12 h-12 rounded-full object-cover border border-purple-100 shadow-sm"
                />
                <div>
                  <h4 className="font-bold text-sm text-gray-900">{product.seller?.fullName}</h4>
                  <div className="flex items-center gap-1.5 text-xs text-amber-500 font-bold mt-0.5">
                    <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                    <span>
                      {(product.seller?.reviewCount || 0) > 0 && product.seller?.rating
                        ? product.seller.rating.toFixed(1)
                        : 'Nouveau'}
                    </span>
                    <span className="text-gray-400 font-normal">({product.seller?.reviewCount || 0} avis)</span>
                  </div>
                </div>
              </div>

              {/* Trust badge */}
              {product.seller?.trustScore != null && (
                <div className="text-right">
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-1 rounded-full border border-emerald-200">
                    <ShieldCheck className="w-3.5 h-3.5 text-emerald-600" />
                    Score {Math.round(product.seller.trustScore)}%
                  </span>
                </div>
              )}
            </div>

            {!isOwner && product.seller?.id && (
              <div className="mt-3.5 p-3 rounded-2xl bg-slate-50 border border-slate-200/80 flex flex-wrap items-center justify-between gap-2.5">
                {contactUnlockStatus?.unlocked && contactUnlockStatus.sellerPhone ? (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                        <Phone className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-emerald-700 block">
                          Téléphone du vendeur
                        </span>
                        <a
                          href={`tel:${contactUnlockStatus.sellerPhone}`}
                          className="text-xs sm:text-sm font-black text-gray-900 hover:text-purple-700 truncate block"
                        >
                          {contactUnlockStatus.sellerPhone}
                        </a>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleCopySellerPhone(contactUnlockStatus.sellerPhone!)}
                      className="px-3 py-1.5 rounded-xl bg-white hover:bg-gray-100 border border-gray-200 text-xs font-bold text-gray-700 inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      {copiedSellerPhone ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{copiedSellerPhone ? 'Copié' : 'Copier'}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-8 h-8 rounded-xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
                        <Lock className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <span className="text-[10px] font-bold uppercase tracking-wider text-gray-500 block">
                          Téléphone du vendeur
                        </span>
                        <span className="text-xs font-bold text-gray-700">Numéro masqué</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      disabled={paymentDisabled}
                      onClick={handleOpenPhoneUnlock}
                      className="px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black inline-flex items-center gap-1.5 shadow-xs cursor-pointer disabled:opacity-50"
                    >
                      <Phone className="w-3.5 h-3.5" />
                      <span>Voir le numéro ({formattedUnlockFee})</span>
                    </button>
                  </>
                )}
              </div>
            )}

            <div className="mt-4 pt-4 border-t border-gray-100 flex items-center justify-between text-xs text-gray-500">
              <span className="flex items-center gap-1">
                <Truck className="w-3.5 h-3.5 text-purple-600" />
                Livraison à domicile & main propre
              </span>
              <button
                onClick={() => setIsReportModalOpen(true)}
                className="text-gray-400 hover:text-purple-700 transition-colors flex items-center gap-1 text-[11px]"
              >
                <Flag className="w-3 h-3" />
                Signaler
              </button>
            </div>
          </div>

          {/* État détaillé de l'article (Défauts & Mesures) */}
          <div className="bg-white rounded-3xl p-6 border border-gray-150 shadow-xs space-y-4">
            <h3 className="font-bold text-sm text-gray-900 flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-purple-700" />
              <span>État détaillé de l'article</span>
            </h3>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="p-3.5 bg-purple-50/40 rounded-2xl border border-purple-100/80 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-purple-800 block">
                  Défauts éventuels
                </span>
                <p className="text-xs text-gray-700 font-medium">
                  {product.defects && product.defects.trim().length > 0
                    ? product.defects
                    : "Aucun défaut signalé par le vendeur"}
                </p>
              </div>

              <div className="p-3.5 bg-gray-50 rounded-2xl border border-gray-150 space-y-1">
                <span className="text-[10px] font-black uppercase tracking-wider text-gray-600 block">
                  Mesures
                </span>
                <p className="text-xs text-gray-700 font-medium">
                  {product.measurements && product.measurements.trim().length > 0
                    ? product.measurements
                    : "Non spécifiées (consultez le vendeur en discussion)"}
                </p>
              </div>
            </div>
          </div>

          {/* Description */}
          <div className="bg-white rounded-3xl p-6 border border-gray-100 shadow-sm space-y-3">
            <h3 className="font-bold text-sm text-gray-900">Description détaillée</h3>
            <p className="text-xs sm:text-sm text-gray-600 leading-relaxed whitespace-pre-line">
              {product.description || "Aucune description détaillée n'a été fournie par le vendeur."}
            </p>
          </div>
        </div>
      </div>
      </div>

      {/* REPORT MODAL (unifiée sur Modal.tsx — US-43) */}
      <Modal
        isOpen={isReportModalOpen}
        onClose={() => setIsReportModalOpen(false)}
        title="Signaler cette annonce"
        subtitle="Votre signalement sera analysé par notre équipe de modération."
        icon={<Flag className="w-4 h-4" />}
        maxWidthClassName="max-w-md"
      >
        {reportSuccess ? (
          <div className="p-4 bg-emerald-50 text-emerald-800 rounded-2xl text-xs font-bold text-center">
            Merci ! Votre signalement a bien été transmis.
          </div>
        ) : (
          <form onSubmit={handleReportSubmit} className="space-y-3">
            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Motif du signalement</label>
              <select
                value={reportReason}
                onChange={(e) => setReportReason(e.target.value as ReportReason)}
                className="w-full p-2.5 text-xs rounded-xl border border-gray-200 focus:ring-2 focus:ring-purple-600"
              >
                <option value="MISLEADING_LISTING">Annonce trompeuse</option>
                <option value="COUNTERFEIT">Contrefaçon présumée</option>
                <option value="SCAM">Arnaque / Fraude</option>
                <option value="FAKE_PROFILE">Faux profil</option>
                <option value="ABUSIVE_BEHAVIOR">Comportement abusif</option>
                <option value="OTHER">Autre motif</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-bold text-gray-700 mb-1">Précisions (facultatif)</label>
              <textarea
                rows={3}
                placeholder="Décrivez le problème constaté..."
                value={reportDetails}
                onChange={(e) => setReportDetails(e.target.value)}
                className="w-full p-2.5 text-xs rounded-xl border border-gray-200 focus:ring-2 focus:ring-purple-600"
              />
            </div>

            <div className="flex items-center gap-2 pt-1">
              <button
                type="button"
                onClick={() => setIsReportModalOpen(false)}
                className="flex-1 py-2.5 bg-gray-100 hover:bg-gray-200 text-gray-700 font-bold text-xs rounded-xl transition-colors cursor-pointer"
              >
                Annuler
              </button>
              <button
                type="submit"
                className="flex-1 py-2.5 bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs rounded-xl shadow transition-colors cursor-pointer"
              >
                Envoyer le signalement
              </button>
            </div>
          </form>
        )}
      </Modal>
      {product.seller?.id && (
        <SellerPhoneUnlockModal
          isOpen={isUnlockModalOpen}
          onClose={() => setIsUnlockModalOpen(false)}
          sellerId={product.seller.id}
          sellerName={product.seller.fullName}
          productId={product.id}
          feeAmount={unlockFeeAmount}
          defaultPhone={user?.phone || ''}
          returnPath={`/product/${product.id}`}
          onUnlocked={(phone) => {
            setContactUnlockStatus((prev) => ({
              ...(prev || {}),
              sellerId: product.seller!.id,
              sellerName: product.seller!.fullName,
              feeAmount: unlockFeeAmount,
              currency: 'FCFA',
              unlocked: true,
              sellerPhone: phone,
            }));
            showToast('Numéro du vendeur débloqué.', 'success');
          }}
        />
      )}

      {/* Barre d'actions fixe mobile : Discuter + Acheter protégé (comme le natif) */}
      {!isOwner && (
        <div
          className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-slate-200 px-4 pt-3.5 flex gap-2"
          style={{ paddingBottom: 'calc(0.875rem + env(safe-area-inset-bottom, 0px))' }}
        >
          <button
            type="button"
            onClick={handleContactSeller}
            disabled={messagingDisabled || chatLoading}
            className="flex-1 min-w-0 py-3.5 rounded-xl bg-purple-50 text-purple-700 font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <MessageSquare className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {messagingDisabled ? 'Indisponible' : chatLoading ? 'Ouverture...' : 'Discuter'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleBuyNow}
            disabled={isUnavailable || paymentDisabled}
            className="flex-1 min-w-0 py-3.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-sm inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <ShoppingBag className="w-4 h-4 shrink-0" />
            <span className="truncate">
              {paymentDisabled
                ? 'Paiements coupés'
                : isSold
                  ? 'Vendu'
                  : isReserved
                    ? 'Réservé'
                    : 'Acheter protégé'}
            </span>
          </button>
        </div>
      )}
    </div>
  );
};

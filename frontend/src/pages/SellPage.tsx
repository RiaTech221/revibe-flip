/**
 * Page de Création d'Annonce (Vendre un Article) ReVibe FliP
 *
 * Parcours court et guidé en 4 étapes :
 *  * 1. Photos (import multi-photos existant, 1 à 5 photos)
 *  * 2. Informations (titre, catégorie, état, description, détails)
 *  * 3. Prix (prix de vente, prix d'origine, net vendeur estimé)
 *  * 4. Aperçu complet avant publication
 */

import React, { useState, useEffect } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { productApi, categoryApi, uploadApi } from '../services/api';
import { sellerApi, SellerEligibility } from '../services/sellerService';
import { prepareImageForUpload } from '../utils/imageUploadOptimize';
import { formatImageUrl } from '../utils/imageUrl';
import { Category, ProductCondition } from '../types';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { extractPlatformErrorMessage, featureBlocked } from '../utils/platformStatus';
import {
  PUBLISH_STEPS,
  PublishStepId,
  ListingFieldErrors,
  ListingFieldKey,
  getPublishStepIndex,
  nextPublishStep,
  prevPublishStep,
  validateListingStep,
  extractListingServerErrors,
  estimateSellerPayout,
} from '../utils/sellerListingForm';
import {
  Plus,
  X,
  Camera,
  CheckCircle2,
  AlertCircle,
  ArrowRight,
  ChevronLeft,
  Eye,
  MapPin,
  Tag,
} from 'lucide-react';

const CONDITION_LABELS: Record<ProductCondition, string> = {
  NEW_WITH_TAG: 'Neuf avec étiquette',
  VERY_GOOD: 'Très bon état',
  GOOD: 'Bon état',
  SATISFACTORY: 'État satisfaisant',
};

export const SellPage: React.FC = () => {
  const { isAuthenticated } = useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const publicationDisabled = featureBlocked(platformStatus, 'LISTING_PUBLICATION');
  const navigate = useNavigate();

  const [step, setStep] = useState<PublishStepId>('PHOTOS');
  const [categories, setCategories] = useState<Category[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [price, setPrice] = useState<number | ''>('');
  const [originalPrice, setOriginalPrice] = useState<number | ''>('');
  const [categoryId, setCategoryId] = useState<number | ''>('');
  const [condition, setCondition] = useState<ProductCondition>('VERY_GOOD');
  const [defects, setDefects] = useState('');
  const [measurements, setMeasurements] = useState('');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('');
  const [color, setColor] = useState('');
  const [locationCity, setLocationCity] = useState('Dakar');
  const [imageUrls, setImageUrls] = useState<string[]>([]);

  const [uploading, setUploading] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fieldErrors, setFieldErrors] = useState<ListingFieldErrors>({});
  const [eligibility, setEligibility] = useState<SellerEligibility | null>(null);
  const [categoriesError, setCategoriesError] = useState(false);

  const loadInitialData = () => {
    if (!isAuthenticated) {
      navigate('/login?redirect=/sell');
      return;
    }
    setCategoriesError(false);
    sellerApi
      .getEligibility()
      .then((res) => {
        if (res.data?.data) setEligibility(res.data.data);
      })
      .catch(() => {});
    categoryApi
      .getAll()
      .then((res) => {
        if (res.data?.data) {
          setCategories(res.data.data);
          if (res.data.data.length > 0) setCategoryId(res.data.data[0].id);
        }
      })
      .catch((err) => {
        console.error(err);
        setCategoriesError(true);
      });
  };

  useEffect(() => {
    loadInitialData();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [isAuthenticated, navigate]);

  const clearFieldError = (key: ListingFieldKey) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files || files.length === 0) return;

    setError(null);
    clearFieldError('images');
    const remainingSlots = Math.max(0, 5 - imageUrls.length);
    if (remainingSlots === 0) {
      setFieldErrors((prev) => ({
        ...prev,
        images: 'Vous pouvez ajouter au maximum 5 photos par annonce.',
      }));
      e.target.value = '';
      return;
    }

    setUploading(true);
    try {
      const selected = Array.from(files).slice(0, remainingSlots);
      for (const file of selected) {
        const optimized = await prepareImageForUpload(file);
        const res = await uploadApi.uploadFile(optimized, 'products');
        if (res.data?.data) {
          setImageUrls((prev) => [...prev, res.data.data].slice(0, 5));
        }
      }
    } catch (err: any) {
      const platformMsg = extractPlatformErrorMessage(err);
      if (platformMsg) {
        setError(platformMsg);
        return;
      }
      const parsed = extractListingServerErrors(
        err,
        "Erreur lors de l'envoi de l'image. Veuillez réessayer."
      );
      setFieldErrors((prev) => ({
        ...prev,
        images: parsed.generalError || "Erreur lors de l'envoi de l'image.",
      }));
    } finally {
      setUploading(false);
      e.target.value = '';
    }
  };

  const handleRemoveImage = (index: number) => {
    setImageUrls((prev) => prev.filter((_, idx) => idx !== index));
    clearFieldError('images');
  };

  const numPrice = typeof price === 'number' ? price : 0;
  const { commission: platformCommission, netPayout: sellerPayout } = estimateSellerPayout(numPrice);
  const stepIndex = getPublishStepIndex(step);
  const selectedCategoryName =
    categories.find((c) => c.id === Number(categoryId))?.name || 'Catégorie';

  const getValidationInput = () => ({
    images: imageUrls,
    title,
    categoryId,
    condition,
    price,
    originalPrice,
    locationCity,
  });

  const handleNextStep = () => {
    setError(null);
    const errors = validateListingStep(step, getValidationInput());
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      return;
    }
    setFieldErrors({});
    setStep(nextPublishStep(step));
  };

  const handlePrevStep = () => {
    setError(null);
    setStep(prevPublishStep(step));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (publicationDisabled) return;
    setError(null);

    const errors = validateListingStep('ALL', getValidationInput());
    if (Object.keys(errors).length > 0) {
      setFieldErrors(errors);
      if (errors.images) setStep('PHOTOS');
      else if (errors.title || errors.categoryId || errors.condition) setStep('INFO');
      else if (errors.price || errors.originalPrice) setStep('PRICE');
      return;
    }

    setLoading(true);
    try {
      const res = await productApi.create({
        title: title.trim(),
        description: description.trim(),
        price: Number(price),
        originalPrice: originalPrice ? Number(originalPrice) : undefined,
        categoryId: Number(categoryId),
        condition,
        defects: defects || undefined,
        measurements: measurements || undefined,
        brand: brand || undefined,
        size: size || undefined,
        color: color || undefined,
        locationCity,
        imageUrls,
      });

      navigate(`/product/${res.data.data.id}`);
    } catch (err: any) {
      const platformMsg = extractPlatformErrorMessage(err);
      if (platformMsg) {
        setError(platformMsg);
        return;
      }
      const parsed = extractListingServerErrors(
        err,
        "Erreur lors de la publication de l'annonce. Veuillez réessayer."
      );
      setFieldErrors(parsed.fieldErrors);
      setError(parsed.generalError);
      if (parsed.fieldErrors.images) setStep('PHOTOS');
      else if (
        parsed.fieldErrors.title ||
        parsed.fieldErrors.categoryId ||
        parsed.fieldErrors.condition
      ) {
        setStep('INFO');
      } else if (parsed.fieldErrors.price || parsed.fieldErrors.originalPrice) {
        setStep('PRICE');
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      <div className="mb-6 flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <h1 className="text-2xl sm:text-3xl font-black text-gray-900">Vendre un article</h1>
          <p className="text-xs sm:text-sm text-gray-500 mt-1">
            Étape {stepIndex + 1}/{PUBLISH_STEPS.length} — {PUBLISH_STEPS[stepIndex]?.label}
          </p>
        </div>
        <Link
          to="/seller?tab=listings"
          className="text-xs font-bold text-purple-700 hover:underline self-start sm:self-auto"
        >
          Retour à mon Espace Vendeur
        </Link>
      </div>

      {/* Stepper 4 étapes */}
      <ol className="grid grid-cols-4 gap-2 mb-6 text-[11px]">
        {PUBLISH_STEPS.map((s, idx) => {
          const isCurrent = idx === stepIndex;
          const isDone = idx < stepIndex;
          return (
            <li
              key={s.id}
              aria-current={isCurrent ? 'step' : undefined}
              className={`px-2.5 py-2 rounded-2xl text-center font-bold border transition-colors ${
                isCurrent
                  ? 'bg-purple-700 border-purple-700 text-white shadow-xs'
                  : isDone
                  ? 'bg-emerald-50 border-emerald-200 text-emerald-700'
                  : 'bg-white border-gray-200 text-gray-400'
              }`}
            >
              {idx + 1}. {s.label}
            </li>
          );
        })}
      </ol>

      {categoriesError && (
        <div className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-800 text-xs font-semibold flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
          <span className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
            Impossible de charger les catégories. Vérifiez votre connexion.
          </span>
          <button
            type="button"
            onClick={loadInitialData}
            className="self-start sm:self-auto px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white font-bold transition-colors cursor-pointer"
          >
            Réessayer
          </button>
        </div>
      )}

      {eligibility && !eligibility.eligible && (
        <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-xs space-y-2">
          <div className="flex items-center gap-2 font-bold">
            <AlertCircle className="w-4 h-4 shrink-0 text-amber-600" />
            <span>Profil incomplet pour vendre</span>
          </div>
          {eligibility.missingFields?.length > 0 && (
            <p>
              Champs obligatoires manquants :{' '}
              <strong>{eligibility.missingFields.join(', ')}</strong>
            </p>
          )}
          <Link
            to="/profile"
            className="inline-block mt-1 px-3 py-1.5 bg-amber-600 hover:bg-amber-700 text-white font-bold rounded-xl transition-colors"
          >
            Compléter mes informations
          </Link>
        </div>
      )}

      {publicationDisabled && (
        <div
          role="alert"
          className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-2xl text-amber-900 text-xs font-bold flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>
            La publication de nouvelles annonces est temporairement indisponible. Vous pouvez enregistrer un brouillon depuis votre espace vendeur.
          </span>
        </div>
      )}

      {error && (
        <div
          role="alert"
          className="mb-6 p-4 bg-rose-50 border border-rose-200 rounded-2xl text-rose-700 text-xs font-semibold flex items-center gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* ÉTAPE 1 : PHOTOS */}
        {step === 'PHOTOS' && (
          <div className="bg-white rounded-3xl p-6 border border-gray-150 shadow-xs space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-black text-gray-900 flex items-center gap-2">
                  <Camera className="w-4 h-4 text-purple-700" />
                  <span>Photos de l'article (1 à 5 photos)</span>
                </h2>
                <p className="text-xs text-gray-500 mt-0.5">
                  La première photo sera utilisée comme photo principale dans le catalogue.
                </p>
              </div>
              <span className="text-xs font-bold text-purple-700 bg-purple-50 px-2.5 py-1 rounded-full">
                {imageUrls.length}/5
              </span>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 pt-1">
              {imageUrls.map((url, idx) => (
                <div
                  key={`${url}-${idx}`}
                  className="relative aspect-square rounded-2xl overflow-hidden bg-gray-100 border border-gray-200"
                >
                  <img
                    src={formatImageUrl(url) || url}
                    alt={`Photo ${idx + 1}`}
                    className="w-full h-full object-cover"
                  />
                  {idx === 0 && (
                    <span className="absolute bottom-2 left-2 bg-purple-700 text-white text-[10px] font-bold px-2 py-0.5 rounded-full">
                      Principale
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => handleRemoveImage(idx)}
                    aria-label={`Retirer la photo ${idx + 1}`}
                    className="absolute top-2 right-2 p-1 rounded-full bg-black/60 hover:bg-rose-600 text-white cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              ))}

              {imageUrls.length < 5 && (
                <label className="aspect-square rounded-2xl border-2 border-dashed border-gray-200 hover:border-purple-400 hover:bg-purple-50/40 flex flex-col items-center justify-center gap-1.5 cursor-pointer text-gray-500 hover:text-purple-700 transition-colors">
                  <Plus className="w-6 h-6" />
                  <span className="text-xs font-bold">
                    {uploading ? 'Envoi...' : 'Ajouter'}
                  </span>
                  <input
                    type="file"
                    multiple
                    accept="image/jpeg,image/png,image/webp"
                    onChange={handleFileUpload}
                    disabled={uploading}
                    className="hidden"
                  />
                </label>
              )}
            </div>

            {fieldErrors.images && (
              <p className="text-xs font-semibold text-rose-600 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                <span>{fieldErrors.images}</span>
              </p>
            )}
          </div>
        )}

        {/* ÉTAPE 2 : INFORMATIONS */}
        {step === 'INFO' && (
          <div className="bg-white rounded-3xl p-6 border border-gray-150 shadow-xs space-y-4 text-xs">
            <h2 className="text-sm font-black text-gray-900">Informations de l'article</h2>

            <div>
              <label htmlFor="sell-title" className="block font-bold text-gray-700 mb-1">
                Titre de l'annonce *
              </label>
              <input
                id="sell-title"
                type="text"
                value={title}
                onChange={(e) => {
                  setTitle(e.target.value);
                  clearFieldError('title');
                }}
                placeholder="Ex: Grand Boubou Bazin Riche Brodé"
                aria-invalid={Boolean(fieldErrors.title)}
                className={`w-full px-3.5 py-2.5 rounded-xl border font-semibold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 ${
                  fieldErrors.title ? 'border-rose-400 bg-rose-50/40' : 'border-gray-200 bg-gray-50 focus:bg-white'
                }`}
              />
              {fieldErrors.title && (
                <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.title}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sell-category" className="block font-bold text-gray-700 mb-1">
                  Catégorie *
                </label>
                <select
                  id="sell-category"
                  value={categoryId}
                  onChange={(e) => {
                    setCategoryId(Number(e.target.value));
                    clearFieldError('categoryId');
                  }}
                  aria-invalid={Boolean(fieldErrors.categoryId)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border font-semibold text-gray-900 cursor-pointer ${
                    fieldErrors.categoryId ? 'border-rose-400 bg-rose-50/40' : 'border-gray-200 bg-gray-50'
                  }`}
                >
                  <option value="">Sélectionner une catégorie</option>
                  {categories.map((cat) => (
                    <option key={cat.id} value={cat.id}>
                      {cat.name}
                    </option>
                  ))}
                </select>
                {fieldErrors.categoryId && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">
                    {fieldErrors.categoryId}
                  </p>
                )}
              </div>

              <div>
                <label htmlFor="sell-condition" className="block font-bold text-gray-700 mb-1">
                  État de l'article *
                </label>
                <select
                  id="sell-condition"
                  value={condition}
                  onChange={(e) => {
                    setCondition(e.target.value as ProductCondition);
                    clearFieldError('condition');
                  }}
                  aria-invalid={Boolean(fieldErrors.condition)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border font-semibold text-gray-900 cursor-pointer ${
                    fieldErrors.condition ? 'border-rose-400 bg-rose-50/40' : 'border-gray-200 bg-gray-50'
                  }`}
                >
                  {(Object.keys(CONDITION_LABELS) as ProductCondition[]).map((key) => (
                    <option key={key} value={key}>
                      {CONDITION_LABELS[key]}
                    </option>
                  ))}
                </select>
                {fieldErrors.condition && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">
                    {fieldErrors.condition}
                  </p>
                )}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Marque</label>
                <input
                  type="text"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  placeholder="Ex: Nike, Zara, Getzner"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Taille</label>
                <input
                  type="text"
                  value={size}
                  onChange={(e) => setSize(e.target.value)}
                  placeholder="Ex: M, 42, Unique"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Ville</label>
                <input
                  type="text"
                  value={locationCity}
                  onChange={(e) => setLocationCity(e.target.value)}
                  placeholder="Dakar, Thiès..."
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white font-semibold"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block font-bold text-gray-700 mb-1">Couleur</label>
                <input
                  type="text"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                  placeholder="Ex: Bleu roi, Noir"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white font-semibold"
                />
              </div>
              <div>
                <label className="block font-bold text-gray-700 mb-1">Mesures</label>
                <input
                  type="text"
                  value={measurements}
                  onChange={(e) => setMeasurements(e.target.value)}
                  placeholder="Ex: Tour de poitrine 95 cm (Optionnel)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white font-semibold"
                />
              </div>
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Défauts éventuels</label>
              <input
                type="text"
                value={defects}
                onChange={(e) => setDefects(e.target.value)}
                placeholder="Ex: Légère trace sur la manche (Optionnel)"
                className="w-full px-3.5 py-2.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white font-semibold"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Description</label>
              <textarea
                rows={3}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Décrivez la matière, la coupe et l'état réel de l'article..."
                className="w-full p-3.5 rounded-xl border border-gray-200 bg-gray-50 focus:bg-white"
              />
            </div>
          </div>
        )}

        {/* ÉTAPE 3 : PRIX */}
        {step === 'PRICE' && (
          <div className="bg-white rounded-3xl p-6 border border-gray-150 shadow-xs space-y-4 text-xs">
            <h2 className="text-sm font-black text-gray-900">Fixez votre prix</h2>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="sell-price" className="block font-bold text-gray-700 mb-1">
                  Prix de vente (FCFA) *
                </label>
                <input
                  id="sell-price"
                  type="number"
                  min={100}
                  value={price}
                  onChange={(e) => {
                    setPrice(e.target.value === '' ? '' : Number(e.target.value));
                    clearFieldError('price');
                  }}
                  placeholder="Ex: 15000"
                  aria-invalid={Boolean(fieldErrors.price)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border font-black text-purple-700 text-sm focus:outline-none focus:ring-2 focus:ring-purple-600 ${
                    fieldErrors.price ? 'border-rose-400 bg-rose-50/40' : 'border-gray-200 bg-gray-50 focus:bg-white'
                  }`}
                />
                {fieldErrors.price && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">{fieldErrors.price}</p>
                )}
              </div>

              <div>
                <label htmlFor="sell-original-price" className="block font-bold text-gray-700 mb-1">
                  Prix neuf d'origine (facultatif)
                </label>
                <input
                  id="sell-original-price"
                  type="number"
                  min={0}
                  value={originalPrice}
                  onChange={(e) => {
                    setOriginalPrice(e.target.value === '' ? '' : Number(e.target.value));
                    clearFieldError('originalPrice');
                  }}
                  placeholder="Ex: 30000"
                  aria-invalid={Boolean(fieldErrors.originalPrice)}
                  className={`w-full px-3.5 py-2.5 rounded-xl border font-semibold text-gray-900 ${
                    fieldErrors.originalPrice ? 'border-rose-400 bg-rose-50/40' : 'border-gray-200 bg-gray-50 focus:bg-white'
                  }`}
                />
                {fieldErrors.originalPrice && (
                  <p className="mt-1 text-[11px] font-semibold text-rose-600">
                    {fieldErrors.originalPrice}
                  </p>
                )}
              </div>
            </div>

            {numPrice >= 100 && (
              <div className="p-4 rounded-2xl bg-purple-50 border border-purple-200 space-y-1.5">
                <div className="flex justify-between text-gray-600">
                  <span>Prix affiché aux acheteurs :</span>
                  <span className="font-bold text-gray-900">
                    {numPrice.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <div className="flex justify-between text-gray-600">
                  <span>Commission ReVibe FliP (20 %) :</span>
                  <span className="font-bold text-gray-900">
                    - {platformCommission.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
                <div className="pt-2 border-t border-purple-200 flex justify-between text-sm font-black text-purple-950">
                  <span>Votre gain net estimé :</span>
                  <span className="text-purple-700">{sellerPayout.toLocaleString('fr-FR')} FCFA</span>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ÉTAPE 4 : APERÇU AVANT PUBLICATION */}
        {step === 'PREVIEW' && (
          <div className="bg-white rounded-3xl p-6 border border-gray-150 shadow-xs space-y-5 text-xs">
            <div className="flex items-center justify-between pb-3 border-b border-gray-150">
              <div className="flex items-center gap-2">
                <Eye className="w-4 h-4 text-purple-700" />
                <h2 className="text-sm font-black text-gray-900">Aperçu avant publication</h2>
              </div>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 px-2.5 py-0.5 rounded-full">
                Prêt à publier
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-12 gap-5 items-start">
              <div className="sm:col-span-5 space-y-2">
                {imageUrls[0] && (
                  <img
                    src={formatImageUrl(imageUrls[0]) || imageUrls[0]}
                    alt={title}
                    className="w-full aspect-square rounded-2xl object-cover border border-gray-200"
                  />
                )}
                {imageUrls.length > 1 && (
                  <div className="flex gap-2 overflow-x-auto">
                    {imageUrls.slice(1).map((u, idx) => (
                      <img
                        key={`${u}-${idx}`}
                        src={formatImageUrl(u) || u}
                        alt=""
                        className="w-12 h-12 rounded-xl object-cover border border-gray-200 shrink-0"
                      />
                    ))}
                  </div>
                )}
              </div>

              <div className="sm:col-span-7 space-y-3">
                <div>
                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full">
                    <Tag className="w-3 h-3" />
                    {selectedCategoryName}
                  </span>
                  <h3 className="text-lg font-black text-gray-900 mt-1.5">{title}</h3>
                  <p className="text-xl font-black text-purple-700 mt-1">
                    {numPrice.toLocaleString('fr-FR')} FCFA
                  </p>
                </div>

                <div className="flex flex-wrap gap-2 text-[11px] text-gray-600">
                  <span className="px-2.5 py-1 rounded-lg bg-gray-100 font-semibold">
                    {CONDITION_LABELS[condition]}
                  </span>
                  {brand && (
                    <span className="px-2.5 py-1 rounded-lg bg-gray-100 font-semibold">{brand}</span>
                  )}
                  {size && (
                    <span className="px-2.5 py-1 rounded-lg bg-gray-100 font-semibold">
                      Taille {size}
                    </span>
                  )}
                  <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-gray-100 font-semibold">
                    <MapPin className="w-3 h-3" />
                    {locationCity || 'Dakar'}
                  </span>
                </div>

                {description && (
                  <p className="text-gray-600 leading-relaxed whitespace-pre-line">{description}</p>
                )}

                <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-200 flex items-center justify-between text-emerald-900">
                  <span className="font-semibold">Gain net estimé après vente :</span>
                  <span className="font-black text-emerald-700">
                    {sellerPayout.toLocaleString('fr-FR')} FCFA
                  </span>
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Barre d'actions Retour / Continuer / Publier */}
        <div className="flex items-center justify-between gap-3">
          {stepIndex > 0 ? (
            <button
              type="button"
              onClick={handlePrevStep}
              disabled={loading || uploading}
              className="inline-flex items-center gap-1.5 px-4 py-3 rounded-2xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold transition-colors disabled:opacity-50 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
              <span>Retour</span>
            </button>
          ) : (
            <div />
          )}

          {step !== 'PREVIEW' ? (
            <button
              type="button"
              onClick={handleNextStep}
              disabled={uploading}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black shadow-md shadow-purple-700/20 transition-all disabled:opacity-50 cursor-pointer"
            >
              <span>Continuer</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="submit"
              disabled={publicationDisabled || loading || uploading}
              className="inline-flex items-center gap-2 px-6 py-3 rounded-2xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black shadow-md shadow-purple-700/20 transition-all disabled:opacity-50 cursor-pointer"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>{loading ? 'Publication...' : "Publier l'annonce"}</span>
            </button>
          )}
        </div>
      </form>
    </div>
  );
};

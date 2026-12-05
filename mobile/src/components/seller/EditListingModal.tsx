import React, { useEffect, useState } from 'react';
import {
  Modal,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { X, CheckCircle, AlertCircle } from 'lucide-react-native';
import type { Category, Product, ProductCondition } from '../../types';
import { colors, formatPrice } from '../../theme/colors';
import { CategoryPicker, ConditionSelector } from '../sell';
import {
  ListingFieldErrors,
  ListingFieldKey,
  estimateSellerPayout,
  extractListingServerErrors,
  validateListingStep,
} from '../../utils/sellerListingForm';
import { sellerService } from '../../services';

interface EditListingModalProps {
  visible: boolean;
  product: Product | null;
  categories: Category[];
  onClose: () => void;
  onSaved: () => void;
}

/**
 * Modale de modification d'annonce directement dans l'Espace Vendeur Mobile (sans changer d'écran).
 */
export const EditListingModal: React.FC<EditListingModalProps> = ({
  visible,
  product,
  categories,
  onClose,
  onSaved,
}) => {
  const [title, setTitle] = useState('');
  const [priceStr, setPriceStr] = useState('');
  const [description, setDescription] = useState('');
  const [brand, setBrand] = useState('');
  const [size, setSize] = useState('');
  const [city, setCity] = useState('Dakar');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [condition, setCondition] = useState<ProductCondition>('VERY_GOOD');
  const [fieldErrors, setFieldErrors] = useState<ListingFieldErrors>({});
  const [generalError, setGeneralError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (visible && product) {
      setTitle(product.title || '');
      setPriceStr(String(product.price ?? ''));
      setDescription(product.description || '');
      setBrand(product.brand || '');
      setSize(product.size || '');
      setCity(product.locationCity || product.city || 'Dakar');
      setCategoryId(product.categoryId ?? product.category?.id ?? null);
      setCondition((product.condition as ProductCondition) || 'VERY_GOOD');
      setFieldErrors({});
      setGeneralError(null);
    }
  }, [visible, product]);

  const clearFieldError = (key: ListingFieldKey) => {
    if (fieldErrors[key]) {
      setFieldErrors((prev) => {
        const next = { ...prev };
        delete next[key];
        return next;
      });
    }
  };

  const handleSave = async () => {
    if (!product || saving) return;
    setGeneralError(null);
    const existingImages =
      product.images && product.images.length > 0
        ? product.images
        : product.primaryImage
        ? [product.primaryImage]
        : [];

    const errs = validateListingStep('ALL', {
      images: existingImages.length > 0 ? existingImages : ['existing'],
      title,
      categoryId,
      condition,
      price: priceStr,
      locationCity: city,
    });
    delete errs.images;

    if (Object.keys(errs).length > 0) {
      setFieldErrors(errs);
      return;
    }

    setSaving(true);
    try {
      await sellerService.updateProduct(product.id, {
        title: title.trim(),
        description: description.trim(),
        price: Number(priceStr),
        categoryId: Number(categoryId),
        condition,
        brand: brand.trim() || undefined,
        size: size.trim() || undefined,
        locationCity: city.trim() || 'Dakar',
        images: existingImages,
      });
      onSaved();
      onClose();
    } catch (err: any) {
      const parsed = extractListingServerErrors(
        err,
        "Impossible d'enregistrer les modifications."
      );
      setFieldErrors(parsed.fieldErrors);
      setGeneralError(parsed.generalError);
    } finally {
      setSaving(false);
    }
  };

  const numericPrice = Number(priceStr) || 0;
  const { netPayout } = estimateSellerPayout(numericPrice);

  return (
    <Modal
      visible={visible}
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={() => {
        if (!saving) onClose();
      }}
    >
      <SafeAreaView style={styles.safeArea}>
        <View style={styles.header}>
          <Text style={styles.headerTitle}>Modifier l'annonce</Text>
          <TouchableOpacity
            onPress={onClose}
            disabled={saving}
            accessibilityRole="button"
            accessibilityLabel="Fermer"
            style={styles.closeBtn}
          >
            <X size={20} color={colors.textPrimary} />
          </TouchableOpacity>
        </View>

        <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
          {generalError ? (
            <View style={styles.errorBanner}>
              <AlertCircle size={16} color={colors.danger} />
              <Text style={styles.errorBannerText}>{generalError}</Text>
            </View>
          ) : null}

          <View style={styles.card}>
            <Text style={styles.label}>Titre *</Text>
            <TextInput
              style={[styles.input, fieldErrors.title && styles.inputError]}
              value={title}
              onChangeText={(v) => {
                setTitle(v);
                clearFieldError('title');
              }}
              placeholder="Titre de l'annonce"
              placeholderTextColor={colors.textSecondary}
            />
            {fieldErrors.title ? (
              <Text style={styles.fieldError}>{fieldErrors.title}</Text>
            ) : null}

            <Text style={styles.label}>Prix (FCFA) *</Text>
            <TextInput
              style={[styles.input, fieldErrors.price && styles.inputError]}
              value={priceStr}
              onChangeText={(v) => {
                setPriceStr(v);
                clearFieldError('price');
              }}
              keyboardType="numeric"
              placeholder="Ex: 15000"
              placeholderTextColor={colors.textSecondary}
            />
            {fieldErrors.price ? (
              <Text style={styles.fieldError}>{fieldErrors.price}</Text>
            ) : numericPrice >= 100 ? (
              <Text style={styles.netHint}>Gain net estimé : {formatPrice(netPayout)}</Text>
            ) : null}

            <Text style={styles.label}>Description</Text>
            <TextInput
              style={[styles.input, styles.textArea]}
              value={description}
              onChangeText={setDescription}
              multiline
              numberOfLines={3}
              placeholder="Description détaillée"
              placeholderTextColor={colors.textSecondary}
            />

            <View style={styles.row}>
              <View style={styles.col}>
                <Text style={styles.label}>Marque</Text>
                <TextInput
                  style={styles.input}
                  value={brand}
                  onChangeText={setBrand}
                  placeholder="Ex: Zara"
                  placeholderTextColor={colors.textSecondary}
                />
              </View>
              <View style={styles.col}>
                <Text style={styles.label}>Taille</Text>
                <TextInput
                  style={styles.input}
                  value={size}
                  onChangeText={setSize}
                  placeholder="Ex: M"
                  placeholderTextColor={colors.textSecondary}
                />
              </View>
            </View>
          </View>

          <CategoryPicker
            categories={categories}
            selectedCategoryId={categoryId}
            onSelect={(id) => {
              setCategoryId(id);
              clearFieldError('categoryId');
            }}
          />
          {fieldErrors.categoryId ? (
            <Text style={styles.fieldError}>{fieldErrors.categoryId}</Text>
          ) : null}

          <ConditionSelector
            selectedCondition={condition}
            onSelect={(c) => {
              setCondition(c);
              clearFieldError('condition');
            }}
          />

          <View style={styles.actionsRow}>
            <TouchableOpacity
              style={styles.cancelBtn}
              onPress={onClose}
              disabled={saving}
            >
              <Text style={styles.cancelBtnText}>Annuler</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.saveBtn, saving && styles.disabled]}
              onPress={handleSave}
              disabled={saving}
            >
              <CheckCircle size={18} color="#ffffff" />
              <Text style={styles.saveBtnText}>
                {saving ? 'Enregistrement…' : 'Enregistrer'}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
};

const styles = StyleSheet.create({
  safeArea: { flex: 1, backgroundColor: colors.background },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  headerTitle: { fontSize: 17, fontWeight: '800', color: colors.textPrimary },
  closeBtn: {
    width: 34,
    height: 34,
    borderRadius: 10,
    backgroundColor: colors.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: { padding: 16, paddingBottom: 40, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.border,
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: 8,
    marginBottom: 4,
  },
  input: {
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.textPrimary,
  },
  inputError: { borderColor: colors.danger, backgroundColor: colors.dangerLight },
  textArea: { minHeight: 74, textAlignVertical: 'top' },
  fieldError: { fontSize: 12, fontWeight: '600', color: colors.danger, marginTop: 4 },
  netHint: { fontSize: 12, fontWeight: '700', color: colors.success, marginTop: 4 },
  row: { flexDirection: 'row', gap: 10 },
  col: { flex: 1 },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: '#FECACA',
  },
  errorBannerText: { flex: 1, fontSize: 12, fontWeight: '600', color: colors.danger },
  actionsRow: { flexDirection: 'row', gap: 10, marginTop: 8 },
  cancelBtn: {
    paddingVertical: 14,
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  cancelBtnText: { fontSize: 14, fontWeight: '700', color: colors.textPrimary },
  saveBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 14,
    borderRadius: 14,
    backgroundColor: colors.primary,
  },
  saveBtnText: { fontSize: 14, fontWeight: '800', color: '#ffffff' },
  disabled: { opacity: 0.6 },
});

export default EditListingModal;

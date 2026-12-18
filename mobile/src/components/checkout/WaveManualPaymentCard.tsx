import React, { useEffect, useState } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Alert,
  Image,
  Linking,
} from 'react-native';
import * as ImagePicker from 'expo-image-picker';
import { CheckCircle2, Clock, Upload, ShieldCheck, ExternalLink } from 'lucide-react-native';
import { colors, formatPrice } from '../../theme/colors';
import { Payment } from '../../types';
import paymentService, { WaveConfigResponse } from '../../services/paymentService';
import uploadService from '../../services/uploadService';
import { formatImageUrl } from '../../utils/imageUrl';
import { isAllowedWavePaymentUrl, normalizeWaveMerchantPhone } from '../../utils/deepLink';

interface WaveManualPaymentCardProps {
  orderId: number;
  orderNumber: string;
  amount: number;
  defaultPhone?: string;
  merchantName?: string;
  merchantPhone?: string;
  instructionsText?: string;
  paymentLink?: string | null;
  waveLinkAvailable?: boolean;
  existingPayment?: Payment | null;
  onProofSubmitted?: (payment: Payment) => void;
}

export const WaveManualPaymentCard: React.FC<WaveManualPaymentCardProps> = ({
  orderId,
  orderNumber,
  amount,
  defaultPhone = '',
  merchantName: initialMerchantName,
  merchantPhone: initialMerchantPhone,
  instructionsText: initialInstructions,
  paymentLink: initialPaymentLink,
  existingPayment,
  onProofSubmitted,
}) => {
  const [config, setConfig] = useState<WaveConfigResponse | null>(null);
  const [waveRef, setWaveRef] = useState(existingPayment?.waveTransactionReference || '');
  const [payerPhone, setPayerPhone] = useState(existingPayment?.payerPhoneNumber || defaultPhone);
  const [proofUrl, setProofUrl] = useState(existingPayment?.proofImageUrl || '');
  const [notes, setNotes] = useState('');
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submittedPayment, setSubmittedPayment] = useState<Payment | null>(
    existingPayment?.status === 'PENDING_VERIFICATION' || existingPayment?.status === 'FUNDS_VERIFIED'
      ? existingPayment
      : null
  );

  useEffect(() => {
    if (!initialMerchantPhone || !initialInstructions || initialPaymentLink === undefined) {
      paymentService.getWaveConfig({ amount, orderNumber }).then(setConfig).catch(() => {});
    }
  }, [amount, orderNumber, initialMerchantPhone, initialInstructions, initialPaymentLink]);

  const merchantName = initialMerchantName || config?.merchantName || 'ReVibe FliP Wave Business';
  const merchantPhone =
    normalizeWaveMerchantPhone(initialMerchantPhone) || normalizeWaveMerchantPhone(config?.merchantPhone);
  const rawPaymentLink = initialPaymentLink ?? config?.paymentLink ?? null;
  const resolvedPaymentLink = isAllowedWavePaymentUrl(rawPaymentLink) ? rawPaymentLink!.trim() : null;
  const instructions =
    initialInstructions ||
    config?.instructions ||
    'Effectuez le transfert Wave du montant exact vers notre compte Wave Business marchand puis renseignez votre référence de transaction.';

  const handleOpenWaveLink = async () => {
    if (!resolvedPaymentLink) return;
    try {
      await Linking.openURL(resolvedPaymentLink);
    } catch {
      Alert.alert('Erreur', 'Impossible d’ouvrir le lien de paiement Wave.');
    }
  };

  const handlePickProof = async () => {
    const perm = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!perm.granted) {
      Alert.alert('Permission requise', 'Autorisez l’accès à la galerie pour joindre une capture.');
      return;
    }
    const picked = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      quality: 0.8,
    });
    if (picked.canceled || !picked.assets?.[0]) return;
    setUploading(true);
    try {
      const url = await uploadService.uploadImage(picked.assets[0], 'payments');
      setProofUrl(url);
    } catch (err: any) {
      Alert.alert('Erreur', err?.message || 'Impossible de téléverser cette image.');
    } finally {
      setUploading(false);
    }
  };

  const handleSubmit = async () => {
    if (!waveRef.trim()) {
      Alert.alert('Référence requise', 'Saisissez votre référence de transaction Wave.');
      return;
    }
    setSubmitting(true);
    try {
      const updated = await paymentService.submitWaveProof(orderId, {
        waveTransactionReference: waveRef.trim(),
        proofImageUrl: proofUrl || undefined,
        payerPhoneNumber: payerPhone.trim() || undefined,
        buyerNotes: notes.trim() || undefined,
      });
      setSubmittedPayment(updated);
      onProofSubmitted?.(updated);
      Alert.alert(
        'Paiement en attente de vérification',
        `Votre référence Wave (${waveRef.trim()}) a été enregistrée pour la commande ${orderNumber}.`
      );
    } catch (err: any) {
      Alert.alert(
        'Erreur',
        err?.response?.data?.message || 'Impossible d’enregistrer votre référence Wave.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (
    submittedPayment &&
    (submittedPayment.status === 'PENDING_VERIFICATION' || submittedPayment.status === 'FUNDS_VERIFIED')
  ) {
    const isFundsVerified = submittedPayment.status === 'FUNDS_VERIFIED';
    return (
      <View style={styles.pendingBox}>
        <View style={styles.rowHeader}>
          <Clock size={18} color={isFundsVerified ? '#0E7490' : '#B45309'} />
          <Text style={styles.pendingTitle}>
            {isFundsVerified ? 'Fonds Wave vérifiés — Validation en cours' : 'Paiement en attente de vérification'}
          </Text>
        </View>
        <Text style={styles.pendingBody}>
          Référence Wave : {submittedPayment.waveTransactionReference}.{' '}
          {isFundsVerified
            ? 'Les fonds ont été constatés sur Wave Business. La validation définitive est en cours.'
            : 'Notre gestionnaire financier vérifie la réception sur Wave Business avant validation.'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.card}>
      <Text style={styles.title}>Paiement Wave Business — {orderNumber}</Text>
      <Text style={styles.instructions}>{instructions}</Text>

      <View style={styles.merchantBox}>
        <Text style={styles.merchantLabel}>Compte Wave Marchand : {merchantName}</Text>
        {merchantPhone ? (
          <Text style={styles.merchantPhone}>{merchantPhone}</Text>
        ) : (
          <Text style={styles.merchantHint}>
            {resolvedPaymentLink ? 'Réglez via le lien Wave Business ci-dessous' : 'Numéro Wave en cours de configuration'}
          </Text>
        )}
        <Text style={styles.merchantAmount}>Montant exact : {formatPrice(amount)}</Text>
        <Text style={styles.merchantRef}>Référence commande unique : {orderNumber}</Text>
        {resolvedPaymentLink && (
          <TouchableOpacity style={styles.waveLinkBtn} onPress={handleOpenWaveLink}>
            <ExternalLink size={16} color="#FFFFFF" />
            <Text style={styles.waveLinkBtnText}>Payer via Wave Business</Text>
          </TouchableOpacity>
        )}
      </View>

      <Text style={styles.label}>Référence de transaction Wave *</Text>
      <TextInput
        style={styles.input}
        placeholder="Ex. T241215WAVE88912"
        placeholderTextColor={colors.textSecondary}
        value={waveRef}
        onChangeText={setWaveRef}
      />

      <Text style={styles.label}>Numéro Wave payeur</Text>
      <TextInput
        style={styles.input}
        placeholder="+221 77 ..."
        placeholderTextColor={colors.textSecondary}
        keyboardType="phone-pad"
        value={payerPhone}
        onChangeText={setPayerPhone}
      />

      <Text style={styles.label}>Note facultative</Text>
      <TextInput
        style={styles.input}
        placeholder="Précision pour le gestionnaire..."
        placeholderTextColor={colors.textSecondary}
        value={notes}
        onChangeText={setNotes}
      />

      <TouchableOpacity
        style={styles.uploadBtn}
        onPress={handlePickProof}
        disabled={uploading}
      >
        <Upload size={16} color={colors.primary} />
        <Text style={styles.uploadBtnText}>
          {uploading ? 'Téléversement...' : proofUrl ? 'Changer la capture' : 'Joindre une capture (facultatif)'}
        </Text>
      </TouchableOpacity>

      {proofUrl ? (
        <Image source={{ uri: formatImageUrl(proofUrl) }} style={styles.previewImg} />
      ) : null}

      <View style={styles.noticeRow}>
        <ShieldCheck size={15} color={colors.primary} />
        <Text style={styles.noticeText}>
          Une capture seule ne valide jamais automatiquement un paiement.
        </Text>
      </View>

      <TouchableOpacity
        style={[styles.submitBtn, (submitting || uploading) && styles.btnDisabled]}
        onPress={handleSubmit}
        disabled={submitting || uploading}
      >
        <CheckCircle2 size={18} color="#FFFFFF" />
        <Text style={styles.submitBtnText}>
          {submitting ? 'Envoi en cours...' : 'Soumettre ma référence Wave'}
        </Text>
      </TouchableOpacity>
    </View>
  );
};

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#BAE6FD',
    marginVertical: 8,
  },
  title: {
    fontSize: 15,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 6,
  },
  instructions: {
    fontSize: 12,
    color: colors.textSecondary,
    lineHeight: 17,
    marginBottom: 10,
  },
  merchantBox: {
    backgroundColor: '#ECFEFF',
    borderRadius: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#A5F3FC',
    marginBottom: 12,
    gap: 3,
  },
  merchantLabel: { fontSize: 12, fontWeight: '700', color: '#164E63' },
  merchantPhone: { fontSize: 16, fontWeight: '900', color: '#0E7490' },
  merchantHint: { fontSize: 12, fontWeight: '700', color: '#0E7490' },
  merchantAmount: { fontSize: 13, fontWeight: '800', color: colors.primary },
  merchantRef: { fontSize: 12, fontWeight: '700', color: colors.textPrimary },
  waveLinkBtn: {
    marginTop: 8,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: '#0E7490',
    paddingVertical: 11,
    borderRadius: 10,
  },
  waveLinkBtnText: {
    color: '#FFFFFF',
    fontSize: 13,
    fontWeight: '800',
  },
  label: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 4,
    marginTop: 6,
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
  uploadBtn: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingVertical: 11,
    borderRadius: 10,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  uploadBtnText: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  previewImg: {
    width: '100%',
    height: 150,
    borderRadius: 10,
    marginTop: 8,
  },
  noticeRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    marginTop: 10,
  },
  noticeText: {
    flex: 1,
    fontSize: 11,
    color: colors.textSecondary,
  },
  submitBtn: {
    marginTop: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
  },
  submitBtnText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '800',
  },
  btnDisabled: {
    opacity: 0.6,
  },
  pendingBox: {
    backgroundColor: '#FFFBEB',
    borderRadius: 14,
    padding: 16,
    borderWidth: 1,
    borderColor: '#FDE68A',
    marginVertical: 8,
    gap: 6,
  },
  rowHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  pendingTitle: {
    fontSize: 14,
    fontWeight: '800',
    color: '#92400E',
  },
  pendingBody: {
    fontSize: 12,
    color: '#78350F',
    lineHeight: 18,
  },
});

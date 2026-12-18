import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  TextInput,
  TouchableOpacity,
  StyleSheet,
  Linking,
  ActivityIndicator,
} from 'react-native';
import { Lock, Phone, ShieldCheck, RefreshCw } from 'lucide-react-native';
import { PaymentMethod } from '../../types';
import { BottomSheetModal } from '../ui/BottomSheetModal';
import { colors } from '../../theme/colors';
import { contactUnlockService } from '../../services/paymentService';
import { isAllowedPayTechUrl } from '../../utils/deepLink';
import { describePaymentError, extractPaymentErrorInput } from '../../utils/paymentErrorMessages';

interface SellerPhoneUnlockModalProps {
  visible: boolean;
  onClose: () => void;
  sellerId: number;
  sellerName?: string;
  productId?: number;
  conversationId?: number;
  feeAmount?: number;
  defaultPhone?: string;
  onUnlocked: (sellerPhone: string) => void;
}

export const SellerPhoneUnlockModal: React.FC<SellerPhoneUnlockModalProps> = ({
  visible,
  onClose,
  sellerId,
  sellerName,
  productId,
  conversationId,
  feeAmount = 500,
  defaultPhone = '',
  onUnlocked,
}) => {
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('WAVE');
  const [phoneNumber, setPhoneNumber] = useState(defaultPhone);
  const [pendingRef, setPendingRef] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [verifying, setVerifying] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (visible) {
      setError(null);
      if (defaultPhone && !phoneNumber) {
        setPhoneNumber(defaultPhone);
      }
    }
  }, [visible, defaultPhone]);

  const formattedFee = `${Math.round(feeAmount).toLocaleString('fr-FR')} FCFA`;

  const handleInitiate = async () => {
    if (!phoneNumber.trim()) {
      setError('Veuillez saisir votre numéro Mobile Money.');
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const init = await contactUnlockService.initiate({
        sellerId,
        productId,
        conversationId,
        paymentMethod,
        phoneNumber: phoneNumber.trim(),
      });
      if (init?.alreadyUnlocked && init.sellerPhone) {
        onUnlocked(init.sellerPhone);
        onClose();
        return;
      }
      if (!isAllowedPayTechUrl(init?.redirectUrl)) {
        const generic = describePaymentError({});
        setError(`${generic.title} ${generic.action}`);
        return;
      }
      setPendingRef(init.reference || null);
      await Linking.openURL(init.redirectUrl!);
    } catch (e: any) {
      const described = describePaymentError(extractPaymentErrorInput(e));
      setError(`${described.title} ${described.action}`);
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    setVerifying(true);
    setError(null);
    try {
      const status = pendingRef
        ? await contactUnlockService.verify(pendingRef)
        : await contactUnlockService.getSellerStatus(sellerId);
      if (status?.unlocked && status.sellerPhone) {
        setPendingRef(null);
        onUnlocked(status.sellerPhone);
        onClose();
      } else {
        setError("Le paiement n'est pas encore confirmé. Réessayez après validation PayTech.");
      }
    } catch (e: any) {
      const described = describePaymentError(extractPaymentErrorInput(e));
      setError(`${described.title} ${described.action}`);
    } finally {
      setVerifying(false);
    }
  };

  return (
    <BottomSheetModal
      visible={visible}
      onClose={onClose}
      title="Débloquer le numéro du vendeur"
      subtitle={
        sellerName
          ? `Accéder au téléphone de ${sellerName}`
          : 'Accéder au téléphone du vendeur'
      }
    >
      <View style={styles.container}>
        <View style={styles.feeBox}>
          <View style={styles.feeLeft}>
            <Lock size={18} color={colors.primary} />
            <View style={{ flex: 1 }}>
              <Text style={styles.feeTitle}>Frais de déblocage</Text>
              <Text style={styles.feeDesc}>Paiement unique pour afficher le numéro</Text>
            </View>
          </View>
          <Text style={styles.feeAmount}>{formattedFee}</Text>
        </View>

        {error ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{error}</Text>
          </View>
        ) : null}

        {pendingRef ? (
          <View style={styles.pendingBox}>
            <Text style={styles.pendingText}>
              Une fois le paiement de {formattedFee} validé sur PayTech, appuyez ci-dessous pour afficher le numéro du vendeur.
            </Text>
            <TouchableOpacity
              style={styles.verifyBtn}
              onPress={handleVerify}
              disabled={verifying}
            >
              {verifying ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <>
                  <RefreshCw size={16} color="#ffffff" />
                  <Text style={styles.verifyBtnText}>Vérifier et voir le numéro</Text>
                </>
              )}
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <Text style={styles.label}>Moyen de paiement Mobile Money *</Text>
            <View style={styles.methodsRow}>
              {(
                [
                  { id: 'WAVE' as PaymentMethod, label: 'Wave' },
                  { id: 'ORANGE_MONEY' as PaymentMethod, label: 'Orange Money' },
                  { id: 'FREE_MONEY' as PaymentMethod, label: 'Free Money' },
                ] as const
              ).map((m) => (
                <TouchableOpacity
                  key={m.id}
                  style={[
                    styles.methodBtn,
                    paymentMethod === m.id && styles.methodBtnActive,
                  ]}
                  onPress={() => setPaymentMethod(m.id)}
                >
                  <Text
                    style={[
                      styles.methodText,
                      paymentMethod === m.id && styles.methodTextActive,
                    ]}
                  >
                    {m.label}
                  </Text>
                </TouchableOpacity>
              ))}
            </View>

            <Text style={styles.label}>Numéro de téléphone payeur *</Text>
            <View style={styles.inputRow}>
              <Phone size={16} color={colors.textSecondary} />
              <TextInput
                style={styles.input}
                value={phoneNumber}
                onChangeText={setPhoneNumber}
                placeholder="+221 77 000 00 00"
                keyboardType="phone-pad"
                placeholderTextColor={colors.textMuted}
              />
            </View>

            <View style={styles.infoBox}>
              <ShieldCheck size={16} color={colors.primary} />
              <Text style={styles.infoText}>
                Le numéro du vendeur sera visible dès validation de votre paiement via PayTech.
              </Text>
            </View>

            <TouchableOpacity
              style={[styles.payBtn, loading && styles.payBtnDisabled]}
              onPress={handleInitiate}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator size="small" color="#ffffff" />
              ) : (
                <Text style={styles.payBtnText}>Payer {formattedFee}</Text>
              )}
            </TouchableOpacity>
          </>
        )}
      </View>
    </BottomSheetModal>
  );
};

const styles = StyleSheet.create({
  container: { gap: 12, paddingBottom: 12 },
  feeBox: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderColor: colors.primaryBorder,
    gap: 10,
  },
  feeLeft: { flexDirection: 'row', alignItems: 'center', gap: 10, flex: 1 },
  feeTitle: { fontSize: 13, fontWeight: '800', color: colors.primary },
  feeDesc: { fontSize: 11, color: colors.textSecondary, marginTop: 2 },
  feeAmount: { fontSize: 16, fontWeight: '900', color: colors.primary },
  errorBox: {
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.dangerLight,
    borderWidth: 1,
    borderColor: colors.danger,
  },
  errorText: { fontSize: 12, fontWeight: '700', color: colors.danger },
  label: { fontSize: 12, fontWeight: '700', color: colors.textPrimary, marginTop: 2 },
  methodsRow: { flexDirection: 'row', gap: 8 },
  methodBtn: {
    flex: 1,
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
  },
  methodBtnActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  methodText: { fontSize: 12, fontWeight: '700', color: colors.textSecondary },
  methodTextActive: { color: colors.primary },
  inputRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  input: { flex: 1, height: 44, fontSize: 14, color: colors.textPrimary },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 10,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  infoText: { flex: 1, fontSize: 11, color: colors.textSecondary, lineHeight: 16 },
  payBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  payBtnDisabled: { opacity: 0.6 },
  payBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
  pendingBox: { gap: 12 },
  pendingText: { fontSize: 13, color: colors.textSecondary, lineHeight: 18 },
  verifyBtn: {
    backgroundColor: colors.primary,
    paddingVertical: 14,
    borderRadius: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
  },
  verifyBtnText: { color: '#ffffff', fontSize: 14, fontWeight: '800' },
});

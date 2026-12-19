/**
 * Écran Tunnel d'Achat et Séquestre (CheckoutScreen) ReVibe FliP Mobile
 *
 * Tunnel en 3 étapes avec retour : Livraison (domicile ou main propre),
 * Paiement Mobile Money (Wave, Orange Money, Free Money) et Confirmation.
 */

import React, { useState, useRef, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  Alert,
  Linking,
} from 'react-native';
import { DeliveryMode, PaymentMethod } from '../types';
import { colors, formatPrice } from '../theme/colors';
import { Header } from '../components/common/Header';
import { ToastBanner } from '../components/common/ToastBanner';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { featureBlocked } from '../utils/platformStatus';
import { isAllowedPayTechUrl } from '../utils/deepLink';
import { estimateOrderAmounts } from '../utils/orderAmounts';
import { describePaymentError, extractPaymentErrorInput } from '../utils/paymentErrorMessages';
import {
  CHECKOUT_STEPS,
  CheckoutStepId,
  getCheckoutStepIndex,
  nextCheckoutStep,
  prevCheckoutStep,
  validateCheckoutStep,
} from '../utils/checkoutSteps';
import {
  PaymentMethodSelector,
  EscrowGuaranteeCard,
  OrderSummaryBox,
  WaveManualPaymentCard,
} from '../components/checkout';
import paymentService, { PaymentInitiationResponse } from '../services/paymentService';
import { orderService } from '../services';
import { Lock, MapPin, Phone, Truck, Handshake } from 'lucide-react-native';

export const CheckoutScreen = ({ route, navigation }: any) => {
  const { status: platformStatus } = usePlatformStatus();
  const paymentDisabled = featureBlocked(platformStatus, 'PAYMENT');
  const { product, agreedPrice, orderId: offerOrderId, offerTotal } = route.params;

  const [step, setStep] = useState<CheckoutStepId>('DELIVERY');
  const [deliveryMode, setDeliveryMode] = useState<DeliveryMode>('HOME_DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('WAVE');
  const [phoneNumber, setPhoneNumber] = useState('');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [pendingOrder, setPendingOrder] = useState<any>(null);
  const [waveManualSession, setWaveManualSession] = useState<PaymentInitiationResponse | null>(null);
  const [providerMode, setProviderMode] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const submitLockRef = useRef(false);

  // Mode provider actif : seul PAYTECH_LEGACY expose Orange Money / Free Money.
  // En cas d'échec du fetch, on reste sur Wave (défaut backend = WAVE_MANUAL).
  useEffect(() => {
    let active = true;
    paymentService
      .getWaveConfig()
      .then((config) => {
        if (active) setProviderMode(config?.providerMode ?? null);
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const isPayTechLegacy = providerMode === 'PAYTECH_LEGACY';
  const effectivePaymentMethod: PaymentMethod = isPayTechLegacy ? paymentMethod : 'WAVE';

  const rawItemPrice = agreedPrice || product.price;
  const estimatedAmounts = estimateOrderAmounts(rawItemPrice, deliveryMode);
  const { totalAmount } = estimatedAmounts;
  const payableTotal = offerOrderId
    ? (offerTotal ?? agreedPrice ?? product.price)
    : totalAmount;
  const stepIndex = getCheckoutStepIndex(step);

  const handleBack = () => {
    if (step === 'DELIVERY') {
      navigation.goBack();
      return;
    }
    setStep(prevCheckoutStep(step));
  };

  const handleNext = () => {
    const err = validateCheckoutStep(step, {
      deliveryMode,
      deliveryAddress,
      phoneNumber,
    });
    if (err) {
      Alert.alert('Information requise', err);
      return;
    }
    setStep(nextCheckoutStep(step));
  };

  const handleProcessPayment = async () => {
    if (submitLockRef.current) return;

    // Offre acceptée : la livraison est déjà figée sur la commande existante,
    // seul le numéro Mobile Money est requis.
    const err = offerOrderId
      ? phoneNumber.trim()
        ? null
        : 'Numéro Mobile Money requis.'
      : validateCheckoutStep('CONFIRMATION', {
          deliveryMode,
          deliveryAddress,
          phoneNumber,
        });
    if (err) {
      Alert.alert('Information requise', err);
      return;
    }

    submitLockRef.current = true;
    setLoading(true);
    try {
      // Paiement d'une offre acceptée : la commande AWAITING_PAYMENT existe déjà
      // côté backend (orderId fourni par l'offre) — ne pas en recréer une.
      let orderIdToPay: number | undefined = offerOrderId;
      if (!orderIdToPay) {
        let order = pendingOrder;
        if (!order) {
          order = await orderService.createOrder({
            productId: product.id,
            deliveryMode,
            deliveryAddress:
              deliveryMode === 'HOME_DELIVERY'
                ? deliveryAddress.trim()
                : 'Remise en main propre convenue',
            deliveryCity: 'Dakar',
            deliveryPhone: phoneNumber.trim(),
          });
          setPendingOrder(order);
        }
        orderIdToPay = order.id;
      }

      const init = await paymentService.initializePayment({
        orderId: orderIdToPay,
        paymentMethod: effectivePaymentMethod,
        phoneNumber: phoneNumber.trim(),
      });

      if (init?.providerMode === 'WAVE_MANUAL' || (init && !init.redirectUrl)) {
        setWaveManualSession(init);
        return;
      }

      if (!isAllowedPayTechUrl(init?.redirectUrl)) {
        const generic = describePaymentError({});
        Alert.alert(generic.title, generic.action);
        return;
      }

      await Linking.openURL(init.redirectUrl!);
      navigation.replace('OrderDetail', { orderId: orderIdToPay });
    } catch (e: any) {
      const described = describePaymentError(extractPaymentErrorInput(e));
      Alert.alert(described.title, described.action);
    } finally {
      submitLockRef.current = false;
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        showBack
        onBack={handleBack}
        title={
          offerOrderId
            ? "Paiement de l'offre acceptée"
            : `Étape ${stepIndex + 1}/3 — ${CHECKOUT_STEPS[stepIndex]?.label}`
        }
      />
      <ToastBanner
        feedback={
          paymentDisabled
            ? {
                type: 'warning',
                message:
                  'Les paiements sont temporairement indisponibles. Veuillez réessayer plus tard.',
              }
            : null
        }
        onDismiss={() => {}}
        autoDismissMs={0}
      />

      {waveManualSession ? (
        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          <WaveManualPaymentCard
            orderId={waveManualSession.orderId}
            orderNumber={waveManualSession.orderNumber}
            amount={waveManualSession.amount}
            defaultPhone={phoneNumber.trim()}
            merchantName={waveManualSession.merchantName}
            merchantPhone={waveManualSession.merchantPhone}
            instructionsText={waveManualSession.instructionsText}
            paymentLink={waveManualSession.paymentLink}
            waveLinkAvailable={waveManualSession.waveLinkAvailable}
            onProofSubmitted={() =>
              navigation.replace('OrderDetail', { orderId: waveManualSession.orderId })
            }
          />
          <TouchableOpacity
            style={styles.backBtn}
            onPress={() =>
              navigation.replace('OrderDetail', { orderId: waveManualSession.orderId })
            }
          >
            <Text style={styles.backBtnText}>Voir ma commande</Text>
          </TouchableOpacity>
        </ScrollView>
      ) : offerOrderId ? (
        <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>Récapitulatif de l'offre</Text>
            <Text style={styles.recapLine}>
              Article : {product?.title || 'Article négocié'}
            </Text>
            <Text style={styles.recapLine}>
              Total à payer sous séquestre : {formatPrice(payableTotal)}
            </Text>
          </View>

          <PaymentMethodSelector
            selectedMethod={effectivePaymentMethod}
            onSelect={setPaymentMethod}
            providerMode={providerMode}
          />
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>Numéro Mobile Money</Text>
            <View style={styles.inputWrapper}>
              <Phone size={18} color={colors.textSecondary} />
              <TextInput
                style={styles.input}
                placeholder="Numéro Mobile Money (ex: 77 123 45 67)"
                placeholderTextColor={colors.textSecondary}
                keyboardType="phone-pad"
                value={phoneNumber}
                onChangeText={setPhoneNumber}
              />
            </View>
          </View>
          <EscrowGuaranteeCard />

          <View style={styles.actionsRow}>
            <TouchableOpacity style={styles.backBtn} onPress={handleBack} disabled={loading}>
              <Text style={styles.backBtnText}>Retour</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.nextBtn, (paymentDisabled || loading) && styles.btnDisabled]}
              onPress={handleProcessPayment}
              disabled={paymentDisabled || loading}
            >
              <Lock size={16} color="#ffffff" />
              <Text style={styles.payButtonText}>
                {loading ? 'Redirection...' : `Payer ${formatPrice(payableTotal)}`}
              </Text>
            </TouchableOpacity>
          </View>
        </ScrollView>
      ) : (
      <ScrollView contentContainerStyle={styles.container} showsVerticalScrollIndicator={false}>
        <View style={styles.stepperRow}>
          {CHECKOUT_STEPS.map((s, idx) => {
            const isActive = idx === stepIndex;
            const isDone = idx < stepIndex;
            return (
              <View
                key={s.id}
                style={[
                  styles.stepPill,
                  isActive && styles.stepPillActive,
                  isDone && styles.stepPillDone,
                ]}
              >
                <Text
                  style={[
                    styles.stepPillText,
                    (isActive || isDone) && styles.stepPillTextActive,
                  ]}
                >
                  {idx + 1}. {s.label}
                </Text>
              </View>
            );
          })}
        </View>

        {step === 'DELIVERY' && (
          <View style={styles.formCard}>
            <Text style={styles.sectionTitle}>Mode de réception</Text>

            <View style={styles.modeRow}>
              <TouchableOpacity
                style={[
                  styles.modeCard,
                  deliveryMode === 'HOME_DELIVERY' && styles.modeCardSelected,
                ]}
                onPress={() => setDeliveryMode('HOME_DELIVERY')}
              >
                <Truck size={18} color={colors.primary} />
                <Text style={styles.modeTitle}>À domicile</Text>
                <Text style={styles.modePrice}>+ 2 000 FCFA</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[
                  styles.modeCard,
                  deliveryMode === 'DIRECT_HANDOVER' && styles.modeCardSelected,
                ]}
                onPress={() => setDeliveryMode('DIRECT_HANDOVER')}
              >
                <Handshake size={18} color={colors.success} />
                <Text style={styles.modeTitle}>Main propre</Text>
                <Text style={[styles.modePrice, { color: colors.success }]}>Gratuit</Text>
              </TouchableOpacity>
            </View>

            {deliveryMode === 'HOME_DELIVERY' && (
              <View style={styles.inputWrapper}>
                <MapPin size={18} color={colors.textSecondary} />
                <TextInput
                  style={styles.input}
                  placeholder="Adresse ou quartier à Dakar (ex: Mermoz...)"
                  placeholderTextColor={colors.textSecondary}
                  value={deliveryAddress}
                  onChangeText={setDeliveryAddress}
                />
              </View>
            )}
          </View>
        )}

        {step === 'PAYMENT' && (
          <>
            <PaymentMethodSelector
              selectedMethod={effectivePaymentMethod}
              onSelect={setPaymentMethod}
              providerMode={providerMode}
            />
            <View style={styles.formCard}>
              <Text style={styles.sectionTitle}>Numéro Mobile Money</Text>
              <View style={styles.inputWrapper}>
                <Phone size={18} color={colors.textSecondary} />
                <TextInput
                  style={styles.input}
                  placeholder="Numéro Mobile Money (ex: 77 123 45 67)"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="phone-pad"
                  value={phoneNumber}
                  onChangeText={setPhoneNumber}
                />
              </View>
            </View>
            <EscrowGuaranteeCard />
          </>
        )}

        {step === 'CONFIRMATION' && (
          <>
            <EscrowGuaranteeCard />
            <OrderSummaryBox product={product} amounts={estimatedAmounts} />
            <View style={styles.formCard}>
              <Text style={styles.recapLine}>
                Mode : {deliveryMode === 'HOME_DELIVERY' ? `Livraison à domicile (${deliveryAddress}, Dakar)` : 'Remise en main propre'}
              </Text>
              <Text style={styles.recapLine}>
                Paiement : {paymentMethod} ({phoneNumber})
              </Text>
            </View>
          </>
        )}

        <View style={styles.actionsRow}>
          <TouchableOpacity
            style={styles.backBtn}
            onPress={handleBack}
            disabled={loading}
          >
            <Text style={styles.backBtnText}>Retour</Text>
          </TouchableOpacity>

          {step !== 'CONFIRMATION' ? (
            <TouchableOpacity style={styles.nextBtn} onPress={handleNext}>
              <Text style={styles.payButtonText}>Continuer</Text>
            </TouchableOpacity>
          ) : (
            <TouchableOpacity
              style={[styles.nextBtn, (paymentDisabled || loading) && styles.btnDisabled]}
              onPress={handleProcessPayment}
              disabled={paymentDisabled || loading}
            >
              <Lock size={16} color="#ffffff" />
              <Text style={styles.payButtonText}>
                {loading ? 'Redirection...' : `Payer ${formatPrice(payableTotal)}`}
              </Text>
            </TouchableOpacity>
          )}
        </View>
      </ScrollView>
      )}
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    padding: 16,
    paddingBottom: 40,
  },
  stepperRow: {
    flexDirection: 'row',
    gap: 8,
    marginBottom: 12,
  },
  stepPill: {
    flex: 1,
    paddingVertical: 8,
    paddingHorizontal: 6,
    borderRadius: 10,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
  },
  stepPillActive: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  stepPillDone: {
    borderColor: colors.success,
    backgroundColor: colors.successLight,
  },
  stepPillText: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.textSecondary,
  },
  stepPillTextActive: {
    color: colors.textPrimary,
  },
  formCard: {
    backgroundColor: colors.surface,
    padding: 16,
    borderRadius: 14,
    marginVertical: 8,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sectionTitle: {
    fontSize: 15,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 12,
  },
  modeRow: {
    flexDirection: 'row',
    gap: 10,
    marginBottom: 10,
  },
  modeCard: {
    flex: 1,
    padding: 12,
    borderRadius: 12,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.background,
    gap: 4,
  },
  modeCardSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.primaryLight,
  },
  modeTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  modePrice: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
  },
  inputWrapper: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.background,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    marginVertical: 6,
    gap: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 12,
    fontSize: 14,
    color: colors.textPrimary,
  },
  recapLine: {
    fontSize: 13,
    color: colors.textSecondary,
    marginBottom: 4,
  },
  actionsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 16,
  },
  backBtn: {
    paddingVertical: 15,
    paddingHorizontal: 18,
    borderRadius: 14,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  backBtnText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  nextBtn: {
    flex: 1,
    backgroundColor: colors.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 15,
    borderRadius: 14,
    gap: 8,
  },
  btnDisabled: {
    opacity: 0.6,
  },
  payButtonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    flexShrink: 1,
    textAlign: 'center',
  },
});

export default CheckoutScreen;

/**
 * Écran d'Inscription (RegisterScreen) ReVibe FliP Mobile
 *
 * Inscription par numéro de téléphone sénégalais (+221) uniquement
 * suivie de l'écran de validation OTP à 2 boutons (Passer / Valider le code).
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  KeyboardAvoidingView,
  Platform,
  Alert,
  ActivityIndicator,
  ScrollView,
} from 'react-native';
import { colors } from '../theme/colors';
import { Header } from '../components/common/Header';
import { ToastBanner } from '../components/common/ToastBanner';
import { CheckCircle2, Eye, EyeOff, Lock, Phone, ShieldCheck } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { featureBlocked } from '../utils/platformStatus';
import { authService } from '../services';
import { TurnstileWidget, isTurnstileEnabled } from '../components/security/TurnstileWidget';
import {
  canSubmitWithTurnstile,
  extractTurnstileErrorMessage,
} from '../utils/turnstileHelpers';
import { validateNewPassword } from '../utils/passwordHelpers';

type RegisterStep = 'phone' | 'otp' | 'password';

const formatSenegalPhone = (raw: string): string => {
  const digits = raw.replace(/\D/g, '').slice(0, 9);
  return [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ]
    .filter(Boolean)
    .join(' ');
};

export const RegisterScreen = ({ navigation }: any) => {
  const { login } = useAuth();
  const { status: platformStatus } = usePlatformStatus();
  const registrationDisabled = featureBlocked(platformStatus, 'REGISTRATION');
  const otpRequired = platformStatus.registrationOtpEnabled !== false;
  const [phoneDisplay, setPhoneDisplay] = useState('');
  const [step, setStep] = useState<RegisterStep>('phone');
  const [fullPhoneForOtp, setFullPhoneForOtp] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [registrationToken, setRegistrationToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);

  const resetTurnstile = () => {
    setTurnstileToken('');
    setTurnstileReset((n) => n + 1);
  };

  const handleBack = () => {
    setErrorMessage(null);
    setInfoMessage(null);
    if (step === 'otp') {
      setStep('phone');
      return;
    }
    if (step === 'password') {
      navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
      return;
    }
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs', { screen: 'Accueil' });
    }
  };

  const showError = (title: string, msg: string) => {
    setErrorMessage(msg);
    setInfoMessage(null);
    if (Platform.OS !== 'web') {
      Alert.alert(title, msg);
    }
  };

  const handleRegister = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    const digits = phoneDisplay.replace(/\D/g, '');
    if (!/^7\d{8}$/.test(digits)) {
      showError('Numéro invalide', 'Veuillez saisir un numéro sénégalais au format 7X XXX XX XX.');
      return;
    }

    const fullPhone = `+221${digits}`;
    if (!otpRequired) {
      const validationError = validateNewPassword(password, confirmPassword);
      if (validationError) {
        showError('Mot de passe invalide', validationError);
        return;
      }
    }
    if (!canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)) {
      showError(
        'Vérification requise',
        'Veuillez valider la vérification anti-bot Cloudflare Turnstile avant de continuer.'
      );
      return;
    }

    setLoading(true);
    try {
      const res = await authService.register(
        {
          phone: fullPhone,
          countryCode: 'SN',
          ...(otpRequired ? {} : { password }),
        },
        turnstileToken || undefined
      );
      resetTurnstile();
      if (res?.token && res?.user) {
        login(res.token, res.user, res.refreshToken);
        navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
        return;
      }
      setFullPhoneForOtp(fullPhone);

      // Contournement OTP automatique (autorisé hors production) :
      // on passe directement à l'étape mot de passe. Si le serveur
      // refuse (profil prod), on affiche l'écran de validation OTP.
      try {
        const skipped = await authService.skipOtp(fullPhone);
        if (skipped?.token) {
          applyVerifiedOtpResponse(skipped);
          return;
        }
      } catch {
        // OTP requis par le serveur : fallback sur l'écran de saisie du code
      }
      setStep('otp');
    } catch (err: any) {
      resetTurnstile();
      showError('Erreur', extractTurnstileErrorMessage(err, "L'inscription a échoué."));
    } finally {
      setLoading(false);
    }
  };

  // Après validation OTP : compte existant -> session directe ; sinon on
  // reçoit un jeton de finalisation et le compte n'est créé qu'à l'envoi
  // du mot de passe via /auth/complete-registration.
  const applyVerifiedOtpResponse = (data: any) => {
    if (data?.user) {
      login(data.token, data.user, data.refreshToken);
      navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
      return;
    }
    if (data?.token) {
      setRegistrationToken(data.token);
      setStep('password');
    }
  };

  const handleVerifyOtp = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    const cleanOtp = otpCode.trim();
    if (cleanOtp.length < 4) {
      showError('Code requis', 'Veuillez saisir le code OTP reçu par SMS.');
      return;
    }

    setLoading(true);
    try {
      const data = await authService.verifyOtp({
        phone: fullPhoneForOtp,
        otpCode: cleanOtp,
      });
      applyVerifiedOtpResponse(data);
    } catch (err: any) {
      showError('Erreur', err.response?.data?.message || 'Code OTP invalide ou expiré.');
    } finally {
      setLoading(false);
    }
  };

  const handleSkipOtp = async () => {
    setErrorMessage(null);
    setInfoMessage(null);
    setLoading(true);
    try {
      const data = await authService.skipOtp(fullPhoneForOtp);
      applyVerifiedOtpResponse(data);
    } catch (err: any) {
      showError('Erreur', err.response?.data?.message || 'Impossible de passer la vérification OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleSetPassword = async () => {
    setErrorMessage(null);
    setInfoMessage(null);

    const validationError = validateNewPassword(password, confirmPassword);
    if (validationError) {
      showError('Mot de passe invalide', validationError);
      return;
    }

    if (!registrationToken) {
      showError('Session expirée', 'La session d’inscription a expiré. Veuillez recommencer.');
      return;
    }

    setLoading(true);
    try {
      const data = await authService.completeRegistration({
        registrationToken,
        password,
      });
      if (data?.token && data?.user) {
        login(data.token, data.user, data.refreshToken);
      }
      navigation.reset({ index: 0, routes: [{ name: 'MainTabs' }] });
    } catch (err: any) {
      showError(
        'Erreur',
        err.response?.data?.message || "Erreur lors de l'enregistrement du mot de passe."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleResend = async () => {
    setErrorMessage(null);
    if (!canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)) {
      showError(
        'Vérification requise',
        'Veuillez valider la vérification anti-bot avant de demander un nouveau code OTP.'
      );
      return;
    }

    setLoading(true);
    try {
      await authService.resendOtp(fullPhoneForOtp, turnstileToken || undefined);
      resetTurnstile();
      const msg = 'Un nouveau code OTP a été envoyé par SMS.';
      setInfoMessage(msg);
      if (Platform.OS !== 'web') {
        Alert.alert('Code envoyé', msg);
      }
    } catch (err: any) {
      resetTurnstile();
      showError('Erreur', extractTurnstileErrorMessage(err, 'Impossible de renvoyer le code.'));
    } finally {
      setLoading(false);
    }
  };

  const headerTitle =
    step === 'phone'
      ? 'Créer un compte'
      : step === 'otp'
      ? 'Vérification OTP'
      : 'Créer un mot de passe';

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header
        showBack
        onBack={handleBack}
        title={headerTitle}
        hideNotifications
      />
      <ToastBanner
        feedback={
          registrationDisabled
            ? {
                type: 'warning',
                message:
                  'Les inscriptions sont temporairement indisponibles. Veuillez réessayer plus tard.',
              }
            : null
        }
        onDismiss={() => {}}
        autoDismissMs={0}
      />

      <KeyboardAvoidingView
        style={styles.keyboardArea}
        behavior={Platform.OS === 'ios' ? 'padding' : 'height'}
      >
        <ScrollView
          contentContainerStyle={styles.container}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          showsVerticalScrollIndicator={false}
        >
        {otpRequired && (
          <View style={styles.stepIndicatorRow}>
            <View style={[styles.stepDot, step === 'phone' && styles.stepDotActive]} />
            <View style={[styles.stepDot, step === 'otp' && styles.stepDotActive]} />
            <View style={[styles.stepDot, step === 'password' && styles.stepDotActive]} />
            <Text style={styles.stepLabel}>
              Étape {step === 'phone' ? '1' : step === 'otp' ? '2' : '3'} / 3
            </Text>
          </View>
        )}
        {errorMessage ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMessage}</Text>
          </View>
        ) : null}
        {infoMessage ? (
          <View style={styles.infoBox}>
            <Text style={styles.infoText}>{infoMessage}</Text>
          </View>
        ) : null}
        {step === 'phone' ? (
          <>
            <View style={styles.header}>
              <Text style={styles.title}>Rejoignez la communauté</Text>
              <Text style={styles.subtitle}>
                {otpRequired
                  ? 'Entrez votre numéro sénégalais pour recevoir votre code de vérification par SMS.'
                  : 'Entrez votre numéro sénégalais et créez votre mot de passe pour accéder directement à ReVibe FliP.'}
              </Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Numéro de téléphone *</Text>
              <View style={styles.phoneInputWrap}>
                <View style={styles.prefixBadge}>
                  <Text style={styles.prefixText}>🇸🇳 +221</Text>
                </View>
                <Phone size={18} color={colors.textSecondary} style={styles.inputIcon} />
                <TextInput
                  style={styles.input}
                  value={phoneDisplay}
                  onChangeText={(txt) => setPhoneDisplay(formatSenegalPhone(txt))}
                  placeholder="7X XXX XX XX"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="phone-pad"
                  maxLength={12}
                />
              </View>
            </View>

            {!otpRequired && (
              <>
                <View style={styles.formGroup}>
                  <Text style={styles.label}>Mot de passe *</Text>
                  <View style={styles.inputWrap}>
                    <Lock size={18} color={colors.textSecondary} style={styles.passwordIcon} />
                    <TextInput
                      style={styles.input}
                      value={password}
                      onChangeText={setPassword}
                      placeholder="Min. 8 car. (A-Z, a-z, 0-9)"
                      placeholderTextColor={colors.textSecondary}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      autoComplete="off"
                      textContentType="none"
                      importantForAutofill="no"
                    />
                    <TouchableOpacity
                      onPress={() => setShowPassword((v) => !v)}
                      accessibilityRole="button"
                      accessibilityLabel={
                        showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'
                      }
                      hitSlop={10}
                    >
                      {showPassword ? (
                        <EyeOff size={20} color={colors.textSecondary} />
                      ) : (
                        <Eye size={20} color={colors.textSecondary} />
                      )}
                    </TouchableOpacity>
                  </View>
                </View>

                <View style={styles.formGroup}>
                  <Text style={styles.label}>Confirmer le mot de passe *</Text>
                  <View style={styles.inputWrap}>
                    <Lock size={18} color={colors.textSecondary} style={styles.passwordIcon} />
                    <TextInput
                      style={styles.input}
                      value={confirmPassword}
                      onChangeText={setConfirmPassword}
                      placeholder="••••••••"
                      placeholderTextColor={colors.textSecondary}
                      secureTextEntry={!showPassword}
                      autoCapitalize="none"
                      autoCorrect={false}
                      spellCheck={false}
                      autoComplete="off"
                      textContentType="none"
                      importantForAutofill="no"
                      returnKeyType="done"
                      onSubmitEditing={handleRegister}
                    />
                  </View>
                </View>
              </>
            )}

            <TurnstileWidget
              onToken={setTurnstileToken}
              onError={(msg) => setErrorMessage(msg)}
              resetSignal={turnstileReset}
            />

            <TouchableOpacity
              style={[
                styles.button,
                (registrationDisabled ||
                  loading ||
                  !canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)) &&
                  styles.buttonDisabled,
              ]}
              onPress={handleRegister}
              disabled={
                registrationDisabled ||
                loading ||
                !canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)
              }
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.buttonText}>
                  {otpRequired ? 'Continuer' : 'Créer mon compte'}
                </Text>
              )}
            </TouchableOpacity>

            <View style={styles.footerRow}>
              <Text style={styles.footerText}>Déjà inscrit ?</Text>
              <TouchableOpacity onPress={() => navigation.navigate('Login')}>
                <Text style={styles.footerLink}>Se connecter</Text>
              </TouchableOpacity>
            </View>
          </>
        ) : step === 'otp' ? (
          <>
            <View style={styles.header}>
              <View style={styles.otpIconWrap}>
                <ShieldCheck size={28} color={colors.primary} />
              </View>
              <Text style={styles.title}>Validation SMS</Text>
              <Text style={styles.subtitle}>
                Saisissez le code à 6 chiffres envoyé au {fullPhoneForOtp}.
              </Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Code OTP</Text>
              <View style={styles.inputWrap}>
                <TextInput
                  style={[styles.input, styles.otpInput]}
                  value={otpCode}
                  onChangeText={(txt) => setOtpCode(txt.replace(/\D/g, '').slice(0, 6))}
                  placeholder="123456"
                  placeholderTextColor={colors.textSecondary}
                  keyboardType="number-pad"
                  maxLength={6}
                />
              </View>
            </View>

            <View style={styles.twoBtnRow}>
              <TouchableOpacity
                style={[styles.skipButton, loading && styles.buttonDisabled]}
                onPress={handleSkipOtp}
                disabled={loading}
              >
                <Text style={styles.skipButtonText}>Passer</Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={[styles.validateButton, loading && styles.buttonDisabled]}
                onPress={handleVerifyOtp}
                disabled={loading}
              >
                {loading ? (
                  <ActivityIndicator color="#ffffff" />
                ) : (
                  <Text style={styles.buttonText}>Valider le code</Text>
                )}
              </TouchableOpacity>
            </View>

            <TurnstileWidget
              onToken={setTurnstileToken}
              onError={(msg) => setErrorMessage(msg)}
              resetSignal={turnstileReset}
            />

            <TouchableOpacity
              style={styles.resendWrap}
              onPress={handleResend}
              disabled={loading || !canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)}
            >
              <Text
                style={[
                  styles.footerLink,
                  (loading || !canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)) &&
                    styles.buttonDisabled,
                ]}
              >
                Renvoyer le code
              </Text>
            </TouchableOpacity>
          </>
        ) : (
          <>
            <View style={styles.header}>
              <View style={styles.verifiedBadge}>
                <CheckCircle2 size={15} color="#047857" />
                <Text style={styles.verifiedBadgeText}>Numéro vérifié !</Text>
              </View>
              <Text style={styles.title}>Créer votre mot de passe</Text>
              <Text style={styles.subtitle}>
                Définissez un mot de passe pour vous reconnecter facilement avec votre numéro ({fullPhoneForOtp}).
              </Text>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Nouveau mot de passe *</Text>
              <View style={styles.inputWrap}>
                <Lock size={18} color={colors.textSecondary} style={styles.passwordIcon} />
                <TextInput
                  style={styles.input}
                  value={password}
                  onChangeText={setPassword}
                  placeholder="Min. 8 car. (A-Z, a-z, 0-9)"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  autoComplete="off"
                  textContentType="none"
                  importantForAutofill="no"
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  hitSlop={10}
                >
                  {showPassword ? (
                    <EyeOff size={20} color={colors.textSecondary} />
                  ) : (
                    <Eye size={20} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <View style={styles.formGroup}>
              <Text style={styles.label}>Confirmer le mot de passe *</Text>
              <View style={styles.inputWrap}>
                <Lock size={18} color={colors.textSecondary} style={styles.passwordIcon} />
                <TextInput
                  style={styles.input}
                  value={confirmPassword}
                  onChangeText={setConfirmPassword}
                  placeholder="••••••••"
                  placeholderTextColor={colors.textSecondary}
                  secureTextEntry={!showPassword}
                  autoCapitalize="none"
                  autoCorrect={false}
                  spellCheck={false}
                  autoComplete="off"
                  textContentType="none"
                  importantForAutofill="no"
                  returnKeyType="done"
                  onSubmitEditing={handleSetPassword}
                />
                <TouchableOpacity
                  onPress={() => setShowPassword((v) => !v)}
                  accessibilityRole="button"
                  accessibilityLabel={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  hitSlop={10}
                >
                  {showPassword ? (
                    <EyeOff size={20} color={colors.textSecondary} />
                  ) : (
                    <Eye size={20} color={colors.textSecondary} />
                  )}
                </TouchableOpacity>
              </View>
            </View>

            <TouchableOpacity
              style={[styles.button, loading && styles.buttonDisabled]}
              onPress={handleSetPassword}
              disabled={loading}
            >
              {loading ? (
                <ActivityIndicator color="#ffffff" />
              ) : (
                <Text style={styles.buttonText}>Enregistrer et accéder à la marketplace</Text>
              )}
            </TouchableOpacity>

          </>
        )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
};

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: colors.background,
  },
  container: {
    padding: 24,
    paddingBottom: 40,
  },
  keyboardArea: {
    flex: 1,
  },
  header: {
    marginBottom: 24,
  },
  otpIconWrap: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  title: {
    fontSize: 26,
    fontWeight: '800',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  subtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    lineHeight: 20,
  },
  formGroup: {
    marginBottom: 16,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  phoneInputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    overflow: 'hidden',
  },
  prefixBadge: {
    backgroundColor: '#f1f5f9',
    borderRightWidth: 1,
    borderRightColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 14,
  },
  prefixText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
  },
  inputIcon: {
    marginLeft: 10,
    marginRight: 8,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    paddingRight: 12,
    fontSize: 15,
    color: colors.textPrimary,
  },
  otpInput: {
    textAlign: 'center',
    fontSize: 22,
    fontWeight: '800',
    letterSpacing: 8,
  },
  button: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    paddingHorizontal: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  twoBtnRow: {
    flexDirection: 'row',
    gap: 12,
    marginTop: 12,
  },
  skipButton: {
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  skipButtonText: {
    color: colors.textPrimary,
    fontSize: 15,
    fontWeight: '700',
  },
  validateButton: {
    flex: 1,
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
    textAlign: 'center',
  },
  resendWrap: {
    alignItems: 'center',
    marginTop: 18,
  },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    marginTop: 24,
    gap: 6,
  },
  footerText: {
    color: colors.textSecondary,
    fontSize: 14,
  },
  footerLink: {
    color: colors.primary,
    fontSize: 14,
    fontWeight: '700',
  },
  errorBox: {
    backgroundColor: colors.dangerLight,
    borderColor: '#FECACA',
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
  infoBox: {
    backgroundColor: colors.successLight,
    borderColor: '#A7F3D0',
    borderRadius: 10,
    borderWidth: 1,
    marginBottom: 14,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  infoText: {
    color: '#047857',
    fontSize: 13,
    fontWeight: '600',
  },
  stepIndicatorRow: {
    alignItems: 'center',
    flexDirection: 'row',
    gap: 6,
    marginBottom: 16,
  },
  stepDot: {
    backgroundColor: colors.border,
    borderRadius: 4,
    height: 6,
    width: 18,
  },
  stepDotActive: {
    backgroundColor: colors.primary,
    width: 28,
  },
  stepLabel: {
    color: colors.textSecondary,
    fontSize: 12,
    fontWeight: '700',
    marginLeft: 6,
  },
  verifiedBadge: {
    alignItems: 'center',
    alignSelf: 'flex-start',
    backgroundColor: colors.successLight,
    borderRadius: 999,
    flexDirection: 'row',
    gap: 6,
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 6,
  },
  verifiedBadgeText: {
    color: '#047857',
    fontSize: 12,
    fontWeight: '700',
  },
  passwordIcon: {
    marginRight: 10,
  },
});

export default RegisterScreen;

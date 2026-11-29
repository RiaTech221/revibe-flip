/**
 * Écran de Connexion (LoginScreen) ReVibe FliP Mobile
 *
 * Interface d'authentification mobile :
 *  * - Saisie du numéro de téléphone ou adresse email et mot de passe
 *  * - Gestion des erreurs de connexion et indicateur de chargement
 *  * - Lien vers l'écran d'inscription pour les nouveaux membres
 */

import React, { useState, useEffect } from 'react';
import {
  View,
  Text,
  StyleSheet,
  TextInput,
  TouchableOpacity,
  SafeAreaView,
  KeyboardAvoidingView,
  ScrollView,
  Platform,
  Alert,
  ActivityIndicator,
} from 'react-native';
import { colors } from '../theme/colors';
import { Header } from '../components/common/Header';
import { Phone, Lock, Eye, EyeOff } from 'lucide-react-native';
import { useAuth } from '../context/AuthContext';
import { authService, sellerService } from '../services';
import { TurnstileWidget, isTurnstileEnabled } from '../components/security/TurnstileWidget';
import {
  canSubmitWithTurnstile,
  extractTurnstileErrorMessage,
} from '../utils/turnstileHelpers';

const formatLoginIdentifier = (raw: string): string => {
  if (raw.includes('@')) return raw;
  let digits = raw.replace(/\D/g, '');
  if (digits.startsWith('00221')) digits = digits.slice(5);
  else if (digits.startsWith('221') && digits.length >= 11) digits = digits.slice(3);
  digits = digits.slice(0, 9);
  return [
    digits.slice(0, 2),
    digits.slice(2, 5),
    digits.slice(5, 7),
    digits.slice(7, 9),
  ]
    .filter(Boolean)
    .join(' ');
};

const normalizeLoginIdentifier = (raw: string): string => {
  const trimmed = raw.trim();
  if (trimmed.includes('@')) return trimmed;
  let digits = trimmed.replace(/\D/g, '');
  if (digits.startsWith('00221')) digits = digits.slice(5);
  if (digits.startsWith('221') && digits.length === 11) return `+${digits}`;
  if (digits.length === 9) return `+221${digits}`;
  return trimmed;
};

export const LoginScreen = ({ route, navigation }: any) => {
  const { login } = useAuth();
  const [identifier, setIdentifier] = useState(route?.params?.prefilledIdentifier || '');
  const [loginMode, setLoginMode] = useState<'phone' | 'email'>('phone');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [turnstileToken, setTurnstileToken] = useState('');
  const [turnstileReset, setTurnstileReset] = useState(0);
  const isEmailMode = loginMode === 'email';

  const resetTurnstile = () => {
    setTurnstileToken('');
    setTurnstileReset((n) => n + 1);
  };

  const handleBack = () => {
    if (navigation.canGoBack()) {
      navigation.goBack();
    } else {
      navigation.navigate('MainTabs', { screen: 'Accueil' });
    }
  };

  useEffect(() => {
    if (route?.params?.prefilledIdentifier) {
      setIdentifier(route.params.prefilledIdentifier);
    }
  }, [route?.params?.prefilledIdentifier]);

  const handleLogin = async () => {
    setErrorMessage(null);
    if (!identifier.trim() || !password) {
      const msg = 'Veuillez renseigner votre identifiant et mot de passe.';
      setErrorMessage(msg);
      if (Platform.OS !== 'web') {
        Alert.alert('Champs requis', msg);
      }
      return;
    }

    if (!canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)) {
      const msg = 'Veuillez valider la vérification anti-bot Cloudflare Turnstile avant de vous connecter.';
      setErrorMessage(msg);
      if (Platform.OS !== 'web') {
        Alert.alert('Vérification requise', msg);
      }
      return;
    }

    setLoading(true);
    try {
      const data = await authService.login(
        {
          identifier: isEmailMode ? identifier.trim() : normalizeLoginIdentifier(identifier),
          password,
        },
        turnstileToken || undefined
      );

      if (data?.token) {
        login(data.token, data.user, data.refreshToken);

        try {
          const eligibility = await sellerService.getEligibility();
          if (eligibility?.alreadySeller) {
            navigation.replace('SellerSpace', { eligible: Boolean(eligibility.eligible) });
            return;
          }
        } catch {
          // Contrôle d'éligibilité indisponible : retour à l'accueil
        }

        navigation.replace('MainTabs', { screen: 'Accueil' });
      }
    } catch (err: any) {
      resetTurnstile();
      const msg = extractTurnstileErrorMessage(err, 'Identifiants incorrects.');
      setErrorMessage(msg);
      if (Platform.OS !== 'web') {
        Alert.alert('Erreur de connexion', msg);
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header showBack onBack={handleBack} title="Connexion" hideNotifications />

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
          <View style={styles.header}>
            <Text style={styles.title}>Bon retour parmi nous</Text>
            <Text style={styles.subtitle}>
              Accédez à vos commandes et négociez des articles de seconde main avec séquestre.
            </Text>
          </View>

          <View style={styles.formGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>
                {isEmailMode ? 'Email' : 'Numéro de téléphone'}
              </Text>
              <TouchableOpacity
                onPress={() => setLoginMode(isEmailMode ? 'phone' : 'email')}
                hitSlop={8}
              >
                <Text style={styles.toggleLink}>
                  {isEmailMode ? 'Utiliser le téléphone' : 'Utiliser l’email'}
                </Text>
              </TouchableOpacity>
            </View>
            <View style={styles.inputWrap}>
              {!isEmailMode && (
                <View style={styles.prefixBadge}>
                  <Text style={styles.prefixText}>🇸🇳 +221</Text>
                </View>
              )}
              <Phone size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={identifier}
                onChangeText={(txt) =>
                  setIdentifier(isEmailMode ? txt : formatLoginIdentifier(txt))
                }
                placeholder={isEmailMode ? 'user@exemple.sn' : '77 000 00 00'}
                placeholderTextColor={colors.textSecondary}
                autoCapitalize="none"
                keyboardType={isEmailMode ? 'email-address' : 'phone-pad'}
              />
            </View>
          </View>

          <View style={styles.formGroup}>
            <View style={styles.labelRow}>
              <Text style={styles.label}>Mot de passe</Text>
              <TouchableOpacity
                onPress={() =>
                  navigation.navigate('ForgotPassword', {
                    initialIdentifier: identifier.trim(),
                  })
                }
              >
                <Text style={styles.forgotLink}>Mot de passe oublié ?</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.inputWrap}>
              <Lock size={18} color={colors.textSecondary} style={styles.inputIcon} />
              <TextInput
                style={styles.input}
                value={password}
                onChangeText={setPassword}
                placeholder="••••••••"
                placeholderTextColor={colors.textSecondary}
                secureTextEntry={!showPassword}
              />
              <TouchableOpacity
                onPress={() => setShowPassword((visible) => !visible)}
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

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          <TurnstileWidget
            onToken={setTurnstileToken}
            onError={(msg) => setErrorMessage(msg)}
            resetSignal={turnstileReset}
          />

          <TouchableOpacity
            style={[
              styles.button,
              (loading || !canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)) &&
                styles.buttonDisabled,
            ]}
            onPress={handleLogin}
            disabled={loading || !canSubmitWithTurnstile(isTurnstileEnabled, turnstileToken)}
          >
            {loading ? (
              <ActivityIndicator color="#ffffff" />
            ) : (
              <Text style={styles.buttonText}>Se connecter</Text>
            )}
          </TouchableOpacity>

          <View style={styles.footerRow}>
            <Text style={styles.footerText}>Pas encore de compte ?</Text>
            <TouchableOpacity onPress={() => navigation.navigate('Register')}>
              <Text style={styles.footerLink}>Créer un compte</Text>
            </TouchableOpacity>
          </View>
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
    flexGrow: 1,
    justifyContent: 'center',
    paddingBottom: 40,
  },
  keyboardArea: {
    flex: 1,
  },
  header: {
    marginBottom: 32,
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
    marginBottom: 18,
  },
  labelRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 8,
  },
  label: {
    fontSize: 14,
    fontWeight: '600',
    color: colors.textPrimary,
  },
  toggleLink: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  forgotLink: {
    fontSize: 13,
    fontWeight: '700',
    color: colors.primary,
  },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 12,
    paddingHorizontal: 12,
    overflow: 'hidden',
  },
  prefixBadge: {
    backgroundColor: '#f1f5f9',
    borderRightWidth: 1,
    borderRightColor: colors.border,
    paddingHorizontal: 12,
    paddingVertical: 14,
    marginLeft: -12,
    marginRight: 4,
  },
  prefixText: {
    fontSize: 14,
    fontWeight: '800',
    color: colors.textPrimary,
  },
  inputIcon: {
    marginRight: 10,
  },
  input: {
    flex: 1,
    paddingVertical: 14,
    fontSize: 15,
    color: colors.textPrimary,
  },
  button: {
    backgroundColor: colors.primary,
    paddingVertical: 16,
    borderRadius: 12,
    alignItems: 'center',
    marginTop: 12,
  },
  buttonDisabled: {
    opacity: 0.6,
  },
  buttonText: {
    color: '#ffffff',
    fontSize: 16,
    fontWeight: '700',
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
    marginBottom: 12,
    paddingHorizontal: 12,
    paddingVertical: 10,
  },
  errorText: {
    color: colors.danger,
    fontSize: 13,
    fontWeight: '600',
  },
});

export default LoginScreen;

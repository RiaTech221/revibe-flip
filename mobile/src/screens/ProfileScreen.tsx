/**
 * Écran Espace Profil (ProfileScreen) ReVibe FliP Mobile
 * 
 * Gestion du compte et vue d'ensemble de l'activité utilisateur :
 *  * - En-tête de profil avec avatar, note moyenne, Trust Score et pays de résidence
 *  * - Raccourcis vers Mes Achats, Mes Ventes, Paramètres de sécurité, Aide & FAQ
 *  * - Bouton de déconnexion sécurisée
 */

import React, { useState } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  SafeAreaView,
  TouchableOpacity,
  Alert,
  Modal,
  RefreshControl,
} from 'react-native';
import { colors } from '../theme/colors';
import { Header } from '../components/common/Header';
import { UserProfileHeader, ProfileMenuItem, TransactionsSection } from '../components/profile';
import { useAuth } from '../context/AuthContext';
import {
  Heart,
  CreditCard,
  Settings,
  HelpCircle,
  LogOut,
  User,
  Store,
} from 'lucide-react-native';
import { sellerService } from '../services';

export const ProfileScreen = ({ navigation }: any) => {
  const { user, isAuthenticated, logout } = useAuth();
  const [refreshKey, setRefreshKey] = useState(0);
  const [refreshing, setRefreshing] = useState(false);
  const [showLogoutModal, setShowLogoutModal] = useState(false);
  const [loggingOut, setLoggingOut] = useState(false);

  const onRefresh = () => {
    setRefreshing(true);
    setRefreshKey((k) => k + 1);
    setTimeout(() => setRefreshing(false), 500);
  };

  const performLogout = async () => {
    setLoggingOut(true);
    try {
      await logout();
      setShowLogoutModal(false);
      navigation.navigate('Login');
    } finally {
      setLoggingOut(false);
    }
  };

  const handleLogout = () => {
    setShowLogoutModal(true);
  };

  const openSellerSpace = async () => {
    try {
      const eligibility = await sellerService.getEligibility();
      if (eligibility.eligible || eligibility.alreadySeller) {
        navigation.navigate('SellerSpace', { eligible: eligibility.eligible });
      } else {
        navigation.navigate('MainTabs', { screen: 'Vendre' });
      }
    } catch (err: any) {
      Alert.alert('Erreur', err.response?.data?.message || 'Impossible d’ouvrir votre espace vendeur.');
    }
  };

  if (!isAuthenticated) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <Header title="Mon Profil" />
        <View style={styles.guestContainer}>
          <View style={styles.guestIconCircle}>
            <User size={40} color={colors.primary} />
          </View>
          <Text style={styles.guestTitle}>Connectez-vous à ReVibe</Text>
          <Text style={styles.guestSubtitle}>
            Accédez à vos commandes, vos ventes et sécurisez vos transactions par séquestre.
          </Text>

          <TouchableOpacity
            style={styles.loginBtn}
            onPress={() => navigation.navigate('Login')}
          >
            <Text style={styles.loginBtnText}>Se connecter / S'inscrire</Text>
          </TouchableOpacity>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <Header title="Mon Profil" />

      <ScrollView
        contentContainerStyle={styles.container}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={onRefresh}
            colors={[colors.primary]}
          />
        }
      >
        {/* User Profile Header Subcomponent */}
        <UserProfileHeader user={user} />

        <Text style={styles.sectionTitle}>Vente</Text>
        <ProfileMenuItem
          icon={<Store size={20} color={colors.primary} />}
          label="Espace vendeur"
          onPress={openSellerSpace}
        />

        {/* Section dédiée : Mes commandes / Mes transactions (Acheteur & Vendeur) */}
        <TransactionsSection
          navigation={navigation}
          mode="both"
          refreshKey={refreshKey}
        />

        <Text style={styles.sectionTitle}>Favoris</Text>
        <ProfileMenuItem
          icon={<Heart size={20} color="#EC4899" />}
          label="Mes Favoris"
          onPress={() => navigation.navigate('Favorites')}
        />

        {/* Menu Section: Paramètres & Aide */}
        <Text style={styles.sectionTitle}>Support & Sécurité</Text>
        <ProfileMenuItem
          icon={<CreditCard size={20} color={colors.textSecondary} />}
          label="Comptes Wave & Orange Money"
          onPress={() => {}}
        />
        <ProfileMenuItem
          icon={<Settings size={20} color={colors.textSecondary} />}
          label="Modifier mon profil"
          onPress={() => navigation.navigate('EditProfile')}
        />
        <ProfileMenuItem
          icon={<HelpCircle size={20} color={colors.textSecondary} />}
          label="Centre d'aide ReVibe"
          onPress={() => {}}
        />

        {/* Logout */}
        <View style={styles.logoutWrapper}>
          <ProfileMenuItem
            icon={<LogOut size={20} color={colors.danger} />}
            label="Se déconnecter"
            onPress={handleLogout}
            isDestructive
          />
        </View>
      </ScrollView>

      <Modal
        visible={showLogoutModal}
        transparent
        animationType="fade"
        onRequestClose={() => !loggingOut && setShowLogoutModal(false)}
      >
        <View style={styles.modalBackdrop}>
          <View style={styles.modalCard}>
            <View style={styles.modalIconCircle}>
              <LogOut size={26} color={colors.danger} />
            </View>
            <Text style={styles.modalTitle}>Se déconnecter ?</Text>
            <Text style={styles.modalSubtitle}>
              Vous pourrez vous reconnecter à tout moment pour retrouver vos annonces, messages et commandes.
            </Text>
            <View style={styles.modalActions}>
              <TouchableOpacity
                style={styles.modalCancelBtn}
                onPress={() => setShowLogoutModal(false)}
                disabled={loggingOut}
                activeOpacity={0.8}
              >
                <Text style={styles.modalCancelText}>Annuler</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.modalConfirmBtn, loggingOut && styles.modalBtnDisabled]}
                onPress={performLogout}
                disabled={loggingOut}
                activeOpacity={0.85}
              >
                <Text style={styles.modalConfirmText}>
                  {loggingOut ? 'Déconnexion...' : 'Déconnexion'}
                </Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
  sectionTitle: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.textSecondary,
    marginTop: 18,
    marginBottom: 8,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
  },
  logoutWrapper: {
    marginTop: 20,
  },
  guestContainer: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 30,
  },
  guestIconCircle: {
    width: 80,
    height: 80,
    borderRadius: 40,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 16,
  },
  guestTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: colors.textPrimary,
    marginBottom: 8,
  },
  guestSubtitle: {
    fontSize: 14,
    color: colors.textSecondary,
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 24,
  },
  loginBtn: {
    backgroundColor: colors.primary,
    paddingHorizontal: 32,
    paddingVertical: 14,
    borderRadius: 12,
  },
  loginBtnText: {
    color: '#ffffff',
    fontSize: 15,
    fontWeight: '700',
  },
  modalBackdrop: {
    alignItems: 'center',
    backgroundColor: 'rgba(15, 23, 42, 0.55)',
    flex: 1,
    justifyContent: 'center',
    padding: 24,
  },
  modalCard: {
    alignItems: 'center',
    backgroundColor: colors.white,
    borderRadius: 22,
    maxWidth: 360,
    paddingHorizontal: 22,
    paddingVertical: 24,
    width: '100%',
  },
  modalIconCircle: {
    alignItems: 'center',
    backgroundColor: colors.dangerLight,
    borderRadius: 28,
    height: 56,
    justifyContent: 'center',
    marginBottom: 14,
    width: 56,
  },
  modalTitle: {
    color: colors.textPrimary,
    fontSize: 19,
    fontWeight: '800',
    marginBottom: 8,
    textAlign: 'center',
  },
  modalSubtitle: {
    color: colors.textSecondary,
    fontSize: 13,
    lineHeight: 19,
    marginBottom: 22,
    textAlign: 'center',
  },
  modalActions: {
    flexDirection: 'row',
    gap: 10,
    width: '100%',
  },
  modalCancelBtn: {
    alignItems: 'center',
    backgroundColor: colors.background,
    borderColor: colors.border,
    borderRadius: 12,
    borderWidth: 1,
    flex: 1,
    paddingVertical: 13,
  },
  modalCancelText: {
    color: colors.textPrimary,
    fontSize: 14,
    fontWeight: '700',
  },
  modalConfirmBtn: {
    alignItems: 'center',
    backgroundColor: colors.danger,
    borderRadius: 12,
    flex: 1,
    paddingVertical: 13,
  },
  modalConfirmText: {
    color: colors.white,
    fontSize: 14,
    fontWeight: '700',
  },
  modalBtnDisabled: {
    opacity: 0.6,
  },
});

export default ProfileScreen;

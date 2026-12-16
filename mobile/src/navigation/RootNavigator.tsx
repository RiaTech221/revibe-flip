/**
 * Navigateur Racine (Stack Navigator) ReVibe FliP Mobile
 * 
 * Définit la pile principale d'écrans de l'application :
 *  * - Onglets principaux MainTabs (TabNavigator)
 *  * - Écrans de détails : fiche article (ProductDetail), fil de chat (Chat), tunnel d'achat (Checkout), commande (OrderDetail)
 *  * - Écrans d'authentification : connexion (Login), inscription (Register)
 *  * - Animations de transition fluide slide_from_right
 */

import React from 'react';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import { RootStackParamList } from '../types/navigation';
import { TabNavigator } from './TabNavigator';
import { ProductDetailScreen } from '../screens/ProductDetailScreen';
import { ChatScreen } from '../screens/ChatScreen';
import { CheckoutScreen } from '../screens/CheckoutScreen';
import { OrderDetailScreen } from '../screens/OrderDetailScreen';
import { LoginScreen } from '../screens/LoginScreen';
import { ForgotPasswordScreen } from '../screens/ForgotPasswordScreen';
import { RegisterScreen } from '../screens/RegisterScreen';
import { FavoritesScreen } from '../screens/FavoritesScreen';
import { SellerSpaceScreen } from '../screens/SellerSpaceScreen';
import { EditProfileScreen } from '../screens/EditProfileScreen';
import { SellScreen } from '../screens/SellScreen';
import { CategoriesScreen } from '../screens/CategoriesScreen';
import { CartScreen } from '../screens/CartScreen';
import { NotificationsPanelModal } from '../components/common/NotificationsPanelModal';
import { CartToast } from '../components/common/CartToast';
import { MaintenanceScreen } from '../screens/MaintenanceScreen';
import { useAuth } from '../context/AuthContext';
import { usePlatformStatus } from '../context/PlatformStatusContext';
import { shouldShowMaintenanceMobile } from '../utils/platformStatus';

const Stack = createNativeStackNavigator<RootStackParamList, 'RootStack'>();

export const RootNavigator = () => {
  const { user } = useAuth();
  const { status, loading, refreshStatus } = usePlatformStatus();

  if (shouldShowMaintenanceMobile(status, user)) {
    return (
      <MaintenanceScreen
        message={status.maintenanceMessage}
        loading={loading}
        onRefresh={refreshStatus}
      />
    );
  }

  return (
    <>
      <Stack.Navigator
        id="RootStack"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        <Stack.Screen name="MainTabs" component={TabNavigator} />
        <Stack.Screen name="ProductDetail" component={ProductDetailScreen} />
        <Stack.Screen name="Chat" component={ChatScreen} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} />
        <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="Favorites" component={FavoritesScreen} />
        <Stack.Screen name="SellerSpace" component={SellerSpaceScreen} />
        <Stack.Screen name="EditProduct" component={SellScreen} />
        <Stack.Screen name="EditProfile" component={EditProfileScreen} />
        <Stack.Screen name="Categories" component={CategoriesScreen} />
        <Stack.Screen name="Panier" component={CartScreen} />
      </Stack.Navigator>
      <NotificationsPanelModal />
      <CartToast />
    </>
  );
};

/**
 * Mini stockage clé-valeur persistant ReVibe FliP Mobile
 *
 * Backend : expo-file-system (documents JSON, un fichier par clé).
 * Utilisé pour le panier invité et autres préférences locales.
 * Toutes les méthodes sont best-effort : jamais d'exception remontée.
 */

import * as FileSystem from 'expo-file-system/legacy';

const fileUriFor = (key: string) =>
  `${FileSystem.documentDirectory}revibe_kv_${key}.json`;

export const localStore = {
  async getItem<T = any>(key: string): Promise<T | null> {
    try {
      const uri = fileUriFor(key);
      const info = await FileSystem.getInfoAsync(uri);
      if (!info.exists) return null;
      const raw = await FileSystem.readAsStringAsync(uri);
      return JSON.parse(raw) as T;
    } catch {
      return null;
    }
  },

  async setItem(key: string, value: any): Promise<void> {
    try {
      const uri = fileUriFor(key);
      await FileSystem.writeAsStringAsync(uri, JSON.stringify(value));
    } catch {
      // Quota / système de fichiers indisponible : ignorer
    }
  },

  async removeItem(key: string): Promise<void> {
    try {
      const uri = fileUriFor(key);
      const info = await FileSystem.getInfoAsync(uri);
      if (info.exists) await FileSystem.deleteAsync(uri);
    } catch {
      // Ignorer
    }
  },
};

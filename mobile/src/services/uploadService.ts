/** Téléversement des photos sélectionnées dans la galerie vers l'API ReVibe (iOS, Android et Web). */

import { Platform } from 'react-native';
import api from '../api';
import type { ImagePickerAsset } from 'expo-image-picker';
import {
  MAX_UPLOAD_IMAGE_BYTES,
  getImageExtensionFromMime,
  validateImageAssetForUpload,
} from '../utils/uploadHelpers';

export { getImageExtensionFromMime, validateImageAssetForUpload };

export const uploadService = {
  uploadProductImage: async (asset: ImagePickerAsset): Promise<string> =>
    uploadService.uploadImage(asset, 'products'),

  uploadImage: async (
    asset: ImagePickerAsset,
    context: 'products' | 'payments' | 'disputes' | 'avatars' | 'general' = 'products'
  ): Promise<string> => {
    const validationError = validateImageAssetForUpload(asset);
    if (validationError) {
      throw new Error(validationError);
    }

    const mimeType = asset.mimeType || 'image/jpeg';
    const ext = getImageExtensionFromMime(mimeType);
    const fileName = asset.fileName || `image-${Date.now()}.${ext}`;

    const formData = new FormData();

    if (Platform.OS === 'web') {
      const webFile = (asset as any).file as File | Blob | undefined;
      let blobToUpload: Blob;

      if (webFile && typeof Blob !== 'undefined' && webFile instanceof Blob) {
        blobToUpload = webFile;
      } else {
        const fetched = await fetch(asset.uri);
        blobToUpload = await fetched.blob();
      }

      if (blobToUpload.size > MAX_UPLOAD_IMAGE_BYTES) {
        throw new Error('Chaque photo doit faire 5 Mo maximum.');
      }

      formData.append('file', blobToUpload, fileName);
    } else {
      formData.append(
        'file',
        {
          uri: asset.uri,
          name: fileName,
          type: mimeType,
        } as any
      );
    }

    formData.append('context', context);

    const response = await api.post('/uploads', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
      // Les images sont validées et nettoyées côté serveur avant stockage ;
      // ce traitement peut dépasser le délai standard de 10 secondes de l'API.
      timeout: 60_000,
    });
    const imageUrl = response.data?.data;
    if (!imageUrl || typeof imageUrl !== 'string') {
      throw new Error('Le serveur n’a pas retourné l’adresse de la photo téléversée.');
    }
    return imageUrl;
  },
};

export default uploadService;

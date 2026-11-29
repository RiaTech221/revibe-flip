/** Utilitaires purs de validation des images avant téléversement (iOS, Android et Web). */

const SUPPORTED_IMAGE_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
export const MAX_UPLOAD_IMAGE_BYTES = 5 * 1024 * 1024;

export function getImageExtensionFromMime(mimeType?: string | null): string {
  const normalized = (mimeType || '').toLowerCase();
  if (normalized === 'image/png') return 'png';
  if (normalized === 'image/webp') return 'webp';
  return 'jpg';
}

export function validateImageAssetForUpload(asset: {
  mimeType?: string | null;
  fileSize?: number | null;
}): string | null {
  if (asset.mimeType && !SUPPORTED_IMAGE_TYPES.includes(asset.mimeType.toLowerCase())) {
    return 'Format non pris en charge. Choisissez une image JPG, PNG ou WebP.';
  }
  if (asset.fileSize && asset.fileSize > MAX_UPLOAD_IMAGE_BYTES) {
    return 'Chaque photo doit faire 5 Mo maximum.';
  }
  return null;
}

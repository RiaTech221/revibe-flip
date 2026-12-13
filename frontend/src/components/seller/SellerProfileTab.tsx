/**
 * Onglet / Vue Vendeur : SellerProfileTab
 * 
 * Module interactif pour la gestion des annonces, commandes, finances ou profil vendeur (SellerProfileTab).
 */

import React from 'react';
import { CheckCircle2, AlertCircle } from 'lucide-react';
import { ProfileAvatarUpload } from '../common/ProfileAvatarUpload';

interface SellerProfileTabProps {
  profileForm: {
    firstName: string;
    lastName: string;
    city: string;
    phone: string;
    address: string;
    profilePicture: string;
  };
  setProfileForm: React.Dispatch<
    React.SetStateAction<{
      firstName: string;
      lastName: string;
      city: string;
      phone: string;
      address: string;
      profilePicture: string;
    }>
  >;
  selectedPhotoFile: File | null;
  photoPreviewUrl: string | null;
  photoMarkedForRemoval: boolean;
  photoError: string | null;
  uploadingPhoto: boolean;
  profileSuccess: string | null;
  profileError: string | null;
  onSelectPhotoFile: (file: File) => void;
  onClearSelectedPhoto: () => void;
  onRemoveCurrentPhoto: () => void;
  onPhotoValidationError: (message: string) => void;
  onSubmit: (e: React.FormEvent) => void;
  updating: boolean;
}

export const SellerProfileTab: React.FC<SellerProfileTabProps> = ({
  profileForm,
  setProfileForm,
  selectedPhotoFile,
  photoPreviewUrl,
  photoMarkedForRemoval,
  photoError,
  uploadingPhoto,
  profileSuccess,
  profileError,
  onSelectPhotoFile,
  onClearSelectedPhoto,
  onRemoveCurrentPhoto,
  onPhotoValidationError,
  onSubmit,
  updating,
}) => {
  return (
    <div className="space-y-3.5 text-xs">
      <form onSubmit={onSubmit} className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-150 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-gray-100">
          <div>
            <h1 className="text-lg font-black text-gray-900 tracking-tight">Profil de la Boutique</h1>
            <p className="text-xs text-gray-500 mt-0.5">Informations du vendeur certifié sur ReVibe FliP</p>
          </div>
          <button
            type="submit"
            disabled={updating || uploadingPhoto}
            className="px-5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs shadow-sm shadow-purple-700/20 transition-all active:scale-95 disabled:opacity-50 cursor-pointer shrink-0"
          >
            {uploadingPhoto
              ? 'Téléversement...'
              : updating
              ? 'Enregistrement...'
              : 'Mettre à jour ma boutique'}
          </button>
        </div>

        {profileSuccess && (
          <div className="px-3.5 py-2.5 bg-emerald-50 border border-emerald-200 rounded-xl text-emerald-800 text-xs font-bold flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>{profileSuccess}</span>
          </div>
        )}

        {profileError && (
          <div
            role="alert"
            className="px-3.5 py-2.5 bg-rose-50 border border-rose-200 rounded-xl text-rose-800 text-xs font-bold flex items-center gap-2"
          >
            <AlertCircle className="w-4 h-4 text-rose-600 shrink-0" />
            <span>{profileError}</span>
          </div>
        )}

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="lg:col-span-4">
            <ProfileAvatarUpload
              currentImageUrl={profileForm.profilePicture}
              previewUrl={photoPreviewUrl}
              selectedFile={selectedPhotoFile}
              fullName={`${profileForm.firstName} ${profileForm.lastName}`.trim() || 'Boutique'}
              error={photoError}
              uploading={uploadingPhoto}
              disabled={updating}
              isMarkedForRemoval={photoMarkedForRemoval}
              onFileSelect={onSelectPhotoFile}
              onClearSelectedFile={onClearSelectedPhoto}
              onRemoveCurrentPhoto={onRemoveCurrentPhoto}
              onValidationError={onPhotoValidationError}
            />
          </div>

          <div className="lg:col-span-8 grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block font-bold text-gray-700 mb-1">Prénom *</label>
              <input
                type="text"
                required
                value={profileForm.firstName}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, firstName: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 text-xs focus:bg-white focus:ring-2 focus:ring-purple-600"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Nom de famille *</label>
              <input
                type="text"
                required
                value={profileForm.lastName}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, lastName: e.target.value }))}
                className="w-full px-3.5 py-2 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 text-xs focus:bg-white focus:ring-2 focus:ring-purple-600"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Ville principale *</label>
              <input
                type="text"
                required
                value={profileForm.city}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, city: e.target.value }))}
                placeholder="Dakar, Thiès..."
                className="w-full px-3.5 py-2 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 text-xs focus:bg-white focus:ring-2 focus:ring-purple-600"
              />
            </div>

            <div>
              <label className="block font-bold text-gray-700 mb-1">Téléphone de contact *</label>
              <input
                type="tel"
                required
                value={profileForm.phone}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, phone: e.target.value }))}
                placeholder="+221 77 000 00 00"
                className="w-full px-3.5 py-2 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 text-xs focus:bg-white focus:ring-2 focus:ring-purple-600"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-bold text-gray-700 mb-1">Adresse / Quartier de retrait</label>
              <input
                type="text"
                value={profileForm.address}
                onChange={(e) => setProfileForm((prev) => ({ ...prev, address: e.target.value }))}
                placeholder="Ex: Liberté 6, Almadies, Mermoz..."
                className="w-full px-3.5 py-2 rounded-xl bg-gray-50 border border-gray-200 text-xs focus:bg-white focus:ring-2 focus:ring-purple-600"
              />
            </div>
          </div>
        </div>
      </form>
    </div>
  );
};

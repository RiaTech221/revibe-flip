/**
 * Section de Gestion Admin : AdminSettingsSection
 * 
 * Module de gestion dédié du back-office ReVibe FliP (AdminSettingsSection).
 */

import React, { useEffect, useState } from 'react';
import { AlertTriangle, Check, ShieldAlert, Wrench } from 'lucide-react';
import { PlatformSettings } from '../../types';
import { useAuth } from '../../context/AuthContext';
import { usePlatformStatus } from '../../context/PlatformStatusContext';
import { adminApi } from '../../services/adminService';
import { Modal } from '../common/Modal';
import { AdminMessageRetentionCard } from './AdminMessageRetentionCard';
import { AdminWaveModeCard } from './AdminWaveModeCard';
import {
  PlatformStatus,
  parsePlatformStatus,
} from '../../utils/platformStatus';

interface AdminSettingsSectionProps {
  platformSettings: PlatformSettings | null;
  commissionRate: number;
  setCommissionRate: (rate: number) => void;
  validationFeeRate: number;
  setValidationFeeRate: (rate: number) => void;
  offerValidityHours: number;
  setOfferValidityHours: (hours: number) => void;
  reservationDurationHours: number;
  setReservationDurationHours: (hours: number) => void;
  platformName: string;
  setPlatformName: (name: string) => void;
  currency: string;
  setCurrency: (cur: string) => void;
  supportEmail: string;
  setSupportEmail: (email: string) => void;
  supportPhone: string;
  setSupportPhone: (phone: string) => void;
  waveMerchantName?: string;
  setWaveMerchantName?: (v: string) => void;
  waveMerchantPhone?: string;
  setWaveMerchantPhone?: (v: string) => void;
  wavePaymentInstructions?: string;
  setWavePaymentInstructions?: (v: string) => void;
  settingsSavedMessage: boolean;
  actionLoading: boolean;
  onSaveSettings: (e: React.FormEvent) => void;
}

export const AdminSettingsSection: React.FC<AdminSettingsSectionProps> = ({
  platformSettings,
  commissionRate,
  setCommissionRate,
  validationFeeRate,
  setValidationFeeRate,
  offerValidityHours,
  setOfferValidityHours,
  reservationDurationHours,
  setReservationDurationHours,
  platformName,
  setPlatformName,
  currency,
  setCurrency,
  supportEmail,
  setSupportEmail,
  supportPhone,
  setSupportPhone,
  waveMerchantName = '',
  setWaveMerchantName,
  waveMerchantPhone = '',
  setWaveMerchantPhone,
  wavePaymentInstructions = '',
  setWavePaymentInstructions,
  settingsSavedMessage,
  actionLoading,
  onSaveSettings,
}) => {
  const { isAdmin } = useAuth();
  const { setStatus: setGlobalPlatformStatus } = usePlatformStatus();

  const [statusForm, setStatusForm] = useState<PlatformStatus | null>(null);
  const [savedMessage, setSavedMessage] = useState<string>('');
  const [savingKey, setSavingKey] = useState<string | null>(null);
  const [statusSavedMsg, setStatusSavedMsg] = useState<string | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [confirmMaintenanceOpen, setConfirmMaintenanceOpen] = useState(false);

  useEffect(() => {
    if (!isAdmin) return;
    let cancelled = false;
    adminApi
      .getPlatformStatus()
      .then((res) => {
        if (cancelled) return;
        const parsed = parsePlatformStatus(res.data?.data);
        setStatusForm(parsed);
        setSavedMessage(parsed.maintenanceMessage || '');
        setGlobalPlatformStatus(parsed);
      })
      .catch(() => {
        if (!cancelled) {
          setStatusError("Impossible de charger l'état de maintenance et les interrupteurs.");
        }
      });
    return () => {
      cancelled = true;
    };
  }, [isAdmin, setGlobalPlatformStatus]);

  const applyPartialStatusUpdate = async (
    patch: Partial<PlatformStatus>,
    key: string,
    feedbackText: string
  ) => {
    setStatusError(null);
    setStatusSavedMsg(null);
    if (patch.maintenanceMessage !== undefined) {
      const trimmedMsg = (patch.maintenanceMessage || '').trim();
      if (trimmedMsg.length > 500) {
        setStatusError('Le message de maintenance ne peut pas dépasser 500 caractères.');
        return;
      }
      if (trimmedMsg.includes('<') || trimmedMsg.includes('>')) {
        setStatusError('Le message de maintenance ne doit pas contenir de balises HTML.');
        return;
      }
    }

    setSavingKey(key);
    try {
      const res = await adminApi.updatePlatformStatus(patch);
      const updated = parsePlatformStatus(res.data?.data);
      setStatusForm(updated);
      setSavedMessage(updated.maintenanceMessage || '');
      setGlobalPlatformStatus(updated);
      setStatusSavedMsg(feedbackText);
      window.setTimeout(() => setStatusSavedMsg(null), 3000);
    } catch (err: any) {
      const status = err?.response?.status;
      if (status === 400 && typeof err?.response?.data?.message === 'string') {
        setStatusError(err.response.data.message);
      } else {
        setStatusError("Erreur lors de la mise à jour de l'interrupteur.");
      }
    } finally {
      setSavingKey(null);
    }
  };

  const handleToggleMaintenance = () => {
    if (!statusForm || savingKey) return;
    if (!statusForm.maintenanceMode) {
      setConfirmMaintenanceOpen(true);
      return;
    }
    applyPartialStatusUpdate(
      { maintenanceMode: false },
      'maintenanceMode',
      'Mode maintenance désactivé. La plateforme est de nouveau ouverte.'
    );
  };

  const handleConfirmEnableMaintenance = () => {
    if (!statusForm) return;
    setConfirmMaintenanceOpen(false);
    applyPartialStatusUpdate(
      {
        maintenanceMode: true,
        maintenanceMessage: (statusForm.maintenanceMessage || '').trim(),
      },
      'maintenanceMode',
      'Mode maintenance activé immédiatement.'
    );
  };

  const handleToggleFeature = (
    key:
      | 'registrationEnabled'
      | 'registrationOtpEnabled'
      | 'paymentEnabled'
      | 'listingPublicationEnabled'
      | 'messagingEnabled'
      | 'contactMaskingBotEnabled',
    label: string
  ) => {
    if (!statusForm || savingKey) return;
    const nextValue = !statusForm[key];
    applyPartialStatusUpdate(
      { [key]: nextValue },
      key,
      `${label} : ${nextValue ? 'activé' : 'coupé'} immédiatement.`
    );
  };

  const handleSaveMessage = () => {
    if (!statusForm || savingKey) return;
    applyPartialStatusUpdate(
      { maintenanceMessage: (statusForm.maintenanceMessage || '').trim() },
      'maintenanceMessage',
      'Message mis à jour immédiatement.'
    );
  };

  const featureToggles: Array<{
    key:
      | 'registrationEnabled'
      | 'registrationOtpEnabled'
      | 'paymentEnabled'
      | 'listingPublicationEnabled'
      | 'messagingEnabled'
      | 'contactMaskingBotEnabled';
    label: string;
    description: string;
  }> = [
    {
      key: 'registrationEnabled',
      label: 'Inscription',
      description: 'Création de nouveaux comptes.',
    },
    {
      key: 'registrationOtpEnabled',
      label: 'OTP à l’inscription',
      description: 'Vérification SMS obligatoire.',
    },
    {
      key: 'paymentEnabled',
      label: 'Paiement',
      description: 'Commandes, paiements et offres.',
    },
    {
      key: 'listingPublicationEnabled',
      label: "Publication d'annonce",
      description: 'Mise en ligne d’annonces actives.',
    },
    {
      key: 'messagingEnabled',
      label: 'Messagerie',
      description: 'Envoi de messages et discussions.',
    },
    {
      key: 'contactMaskingBotEnabled',
      label: 'Bot masquage contacts',
      description: 'Remplace numéros/liens dans le chat.',
    },
  ];

  const currentMessage = statusForm?.maintenanceMessage || '';
  const messageLength = currentMessage.length;
  const messageDirty = statusForm !== null && currentMessage.trim() !== savedMessage.trim();

  return (
    <div className="space-y-3.5 animate-fadeIn">
      {/* Mode maintenance de la plateforme et interrupteurs (US-46, ROLE_ADMIN uniquement) */}
      {isAdmin && (
        <div className="bg-white rounded-2xl p-4 border border-gray-150 shadow-sm space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center shrink-0">
                <Wrench className="w-4 h-4" />
              </div>
              <h3 className="text-sm sm:text-base font-black text-gray-900">
                Maintenance &amp; interrupteurs
              </h3>
            </div>
            {statusForm && (
              <button
                type="button"
                role="switch"
                aria-checked={statusForm.maintenanceMode}
                disabled={savingKey !== null}
                onClick={handleToggleMaintenance}
                className={`px-3 py-1 rounded-full text-xs font-black transition-all cursor-pointer disabled:opacity-60 ${
                  statusForm.maintenanceMode
                    ? 'bg-amber-500 hover:bg-amber-600 text-slate-950 shadow-xs'
                    : 'bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200'
                }`}
              >
                {savingKey === 'maintenanceMode'
                  ? 'Mise à jour...'
                  : statusForm.maintenanceMode
                    ? 'Maintenance activée'
                    : 'Plateforme ouverte'}
              </button>
            )}
          </div>

          {statusSavedMsg && (
            <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <Check className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
              <span>{statusSavedMsg}</span>
            </div>
          )}

          {statusError && (
            <div className="px-3 py-2 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
              <span>{statusError}</span>
            </div>
          )}

          {!statusForm ? (
            <div className="space-y-2.5 animate-pulse">
              <div className="h-10 rounded-xl bg-gray-100" />
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
                <div className="h-12 rounded-xl bg-gray-100" />
                <div className="h-12 rounded-xl bg-gray-100" />
                <div className="h-12 rounded-xl bg-gray-100" />
                <div className="h-12 rounded-xl bg-gray-100" />
              </div>
            </div>
          ) : (
            <div className="space-y-2.5 text-xs">
              {/* Message de maintenance compact sur une ligne */}
              <div className="px-3 py-2 rounded-xl bg-amber-50/60 border border-amber-200/80 flex flex-col sm:flex-row sm:items-center gap-2">
                <label
                  htmlFor="platform-maintenance-msg"
                  className="text-[11px] font-black text-gray-800 whitespace-nowrap shrink-0"
                >
                  Message maintenance :
                </label>
                <input
                  id="platform-maintenance-msg"
                  type="text"
                  maxLength={500}
                  disabled={savingKey !== null}
                  value={currentMessage}
                  onChange={(e) =>
                    setStatusForm((prev) =>
                      prev ? { ...prev, maintenanceMessage: e.target.value } : prev
                    )
                  }
                  placeholder="Ex. : Intervention en cours, retour prévu vers 22h00."
                  className="flex-1 min-w-0 px-3 py-1.5 rounded-lg bg-white border border-gray-200 text-xs font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                />
                <div className="flex items-center gap-2 shrink-0 justify-end">
                  <span
                    className={`text-[10px] font-bold ${
                      messageLength > 500 ? 'text-rose-600' : 'text-gray-400'
                    }`}
                  >
                    {messageLength}/500
                  </span>
                  {messageDirty && (
                    <button
                      type="button"
                      onClick={handleSaveMessage}
                      disabled={savingKey !== null}
                      className="px-3 py-1 rounded-lg bg-slate-900 hover:bg-slate-800 text-white font-bold text-[11px] transition-colors disabled:opacity-50 cursor-pointer"
                    >
                      {savingKey === 'maintenanceMessage' ? '...' : 'Enregistrer'}
                    </button>
                  )}
                </div>
              </div>

              {/* 6 interrupteurs de fonctionnalités */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {featureToggles.map((item) => {
                  const enabled = statusForm[item.key];
                  const isSaving = savingKey === item.key;
                  return (
                    <div
                      key={item.key}
                      className={`px-3 py-2 rounded-xl border flex items-center justify-between gap-2 ${
                        enabled
                          ? 'bg-gray-50/70 border-gray-200'
                          : 'bg-rose-50/60 border-rose-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <p className="font-black text-gray-900 text-xs truncate">{item.label}</p>
                        <p className="text-[10px] text-gray-500 truncate">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        disabled={savingKey !== null}
                        onClick={() => handleToggleFeature(item.key, item.label)}
                        className={`px-2.5 py-1 rounded-full text-[11px] font-black transition-all shrink-0 cursor-pointer disabled:opacity-60 ${
                          enabled
                            ? 'bg-emerald-100 hover:bg-emerald-200 text-emerald-800 border border-emerald-200'
                            : 'bg-rose-600 hover:bg-rose-700 text-white shadow-xs'
                        }`}
                      >
                        {isSaving ? '...' : enabled ? 'Actif' : 'Désactivé'}
                      </button>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <Modal
            isOpen={confirmMaintenanceOpen}
            onClose={() => setConfirmMaintenanceOpen(false)}
            title="Activer le mode maintenance de la plateforme ?"
            subtitle="Les utilisateurs et collaborateurs verront immédiatement la page de maintenance."
            icon={<ShieldAlert className="w-5 h-5 text-amber-600" />}
            footer={
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmMaintenanceOpen(false)}
                  className="px-4 py-2 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
                >
                  Annuler
                </button>
                <button
                  type="button"
                  onClick={handleConfirmEnableMaintenance}
                  className="px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-slate-950 text-xs font-black cursor-pointer"
                >
                  Confirmer l’activation
                </button>
              </div>
            }
          >
            <p className="text-xs text-gray-600 leading-relaxed">
              Vous conserverez un accès complet en tant qu’administrateur. Les webhooks de paiement en cours resteront traités normalement.
            </p>
          </Modal>
        </div>
      )}

      {/* Basculement Wave Business Manuel <-> API Checkout + Webhook (ROLE_ADMIN uniquement) */}
      <AdminWaveModeCard />

      {/* Paramètres de la messagerie — Suppression automatique (US-57, ROLE_ADMIN uniquement) */}
      <AdminMessageRetentionCard />

      {/* Formulaire des paramètres de la plateforme */}
      <form
        onSubmit={onSaveSettings}
        className="bg-white rounded-2xl p-4 sm:p-5 border border-gray-150 shadow-sm space-y-3.5"
      >
        <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-gray-100">
          <h3 className="text-sm sm:text-base font-black text-gray-900">
            Paramètres de la Plateforme
          </h3>
          <button
            type="submit"
            disabled={actionLoading}
            className="px-4 py-1.5 rounded-xl bg-purple-700 text-white font-bold text-xs hover:bg-purple-800 transition-all shadow-sm shadow-purple-700/20 disabled:opacity-50 cursor-pointer"
          >
            Enregistrer les Paramètres
          </button>
        </div>

        {settingsSavedMessage && (
          <div className="px-3 py-2 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <Check className="w-3.5 h-3.5 text-emerald-600" />
            <span>Paramètres enregistrés avec succès. Tous les calculs ont été actualisés.</span>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div>
            <label className="font-bold text-gray-700 block mb-1">
              Commission Plateforme (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="50"
              value={commissionRate}
              onChange={(e) => setCommissionRate(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
            <p className="text-[10px] text-gray-400 mt-0.5">
              Actuel : {platformSettings?.commissionRate || 20}% / vente
            </p>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1">
              Frais Séquestre (%)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="10"
              value={validationFeeRate}
              onChange={(e) => setValidationFeeRate(parseFloat(e.target.value) || 0)}
              className="w-full px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
            <p className="text-[10px] text-gray-400 mt-0.5">
              Actuel : {platformSettings?.validationFeeRate || 1}% (Escrow)
            </p>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1">
              Validité offre chat (h)
            </label>
            <input
              type="number"
              min="1"
              max="168"
              value={offerValidityHours}
              onChange={(e) => setOfferValidityHours(parseInt(e.target.value) || 24)}
              className="w-full px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
            <p className="text-[10px] text-gray-400 mt-0.5">Défaut : 24h</p>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1">
              Durée réservation (h)
            </label>
            <input
              type="number"
              min="1"
              max="168"
              value={reservationDurationHours}
              onChange={(e) => setReservationDurationHours(parseInt(e.target.value) || 24)}
              className="w-full px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
            <p className="text-[10px] text-gray-400 mt-0.5">Défaut : 24h</p>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1">Nom de la Marketplace</label>
            <input
              type="text"
              value={platformName}
              onChange={(e) => setPlatformName(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1">Devise</label>
            <input
              type="text"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1">Email Support</label>
            <input
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1">Téléphone Support (+221...)</label>
            <input
              type="text"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="font-bold text-cyan-900 block mb-1">Nom compte Wave Business marchand</label>
            <input
              type="text"
              value={waveMerchantName}
              onChange={(e) => setWaveMerchantName?.(e.target.value)}
              className="w-full px-3 py-1.5 rounded-xl bg-cyan-50/40 border border-cyan-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="font-bold text-cyan-900 block mb-1">Téléphone Wave Business marchand</label>
            <input
              type="text"
              value={waveMerchantPhone}
              onChange={(e) => setWaveMerchantPhone?.(e.target.value)}
              placeholder="Ex. +221 77 123 45 67"
              className="w-full px-3 py-1.5 rounded-xl bg-cyan-50/40 border border-cyan-200 font-mono font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:bg-white"
            />
          </div>

          <div className="md:col-span-2">
            <label className="font-bold text-cyan-900 block mb-1">Instructions affichées à l&apos;acheteur (Wave manuel)</label>
            <textarea
              rows={2}
              value={wavePaymentInstructions}
              onChange={(e) => setWavePaymentInstructions?.(e.target.value)}
              placeholder="Ex. Transférez le montant exact sur notre Wave Business en indiquant le numéro de commande."
              className="w-full px-3 py-1.5 rounded-xl bg-cyan-50/40 border border-cyan-200 font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-cyan-600 focus:bg-white"
            />
          </div>
        </div>
      </form>
    </div>
  );
};

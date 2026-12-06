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
    key: 'registrationEnabled' | 'paymentEnabled' | 'listingPublicationEnabled' | 'messagingEnabled',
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
    key: 'registrationEnabled' | 'paymentEnabled' | 'listingPublicationEnabled' | 'messagingEnabled';
    label: string;
    description: string;
  }> = [
    {
      key: 'registrationEnabled',
      label: 'Inscription',
      description: 'Création de nouveaux comptes (la connexion reste active).',
    },
    {
      key: 'paymentEnabled',
      label: 'Paiement',
      description: 'Nouvelles commandes, paiements et acceptations d’offres (IPN et suivis en cours préservés).',
    },
    {
      key: 'listingPublicationEnabled',
      label: "Publication d'annonce",
      description: 'Mise en ligne d’annonces actives (les brouillons et modifications restent autorisés).',
    },
    {
      key: 'messagingEnabled',
      label: 'Messagerie',
      description: 'Envoi de messages, nouvelles discussions et offres (la lecture et les signalements restent actifs).',
    },
  ];

  const currentMessage = statusForm?.maintenanceMessage || '';
  const messageLength = currentMessage.length;
  const messageDirty = statusForm !== null && currentMessage.trim() !== savedMessage.trim();

  return (
    <div className="space-y-8 animate-fadeIn">
      {/* Mode maintenance de la plateforme et interrupteurs (US-46, ROLE_ADMIN uniquement) */}
      {isAdmin && (
        <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-150 shadow-sm space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-2xl bg-amber-50 border border-amber-200 text-amber-600 flex items-center justify-center">
                <Wrench className="w-5 h-5" />
              </div>
              <div>
                <h3 className="text-xl font-black text-gray-900">
                  Mode maintenance de la plateforme et interrupteurs
                </h3>
                <p className="text-xs text-gray-500">
                  Chaque interrupteur s’applique automatiquement et immédiatement sans redéploiement.
                </p>
              </div>
            </div>
            {statusForm && (
              <span
                className={`px-3 py-1 rounded-full text-xs font-black ${
                  statusForm.maintenanceMode
                    ? 'bg-amber-100 text-amber-800 border border-amber-300'
                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                }`}
              >
                {statusForm.maintenanceMode ? 'Maintenance active' : 'Plateforme ouverte'}
              </span>
            )}
          </div>

          {statusSavedMsg && (
            <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
              <Check className="w-4 h-4 text-emerald-600" />
              <span>{statusSavedMsg}</span>
            </div>
          )}

          {statusError && (
            <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{statusError}</span>
            </div>
          )}

          {!statusForm ? (
            <div className="space-y-4 animate-pulse">
              <div className="h-28 rounded-2xl bg-gray-100" />
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="h-20 rounded-2xl bg-gray-100" />
                <div className="h-20 rounded-2xl bg-gray-100" />
                <div className="h-20 rounded-2xl bg-gray-100" />
                <div className="h-20 rounded-2xl bg-gray-100" />
              </div>
            </div>
          ) : (
            <div className="space-y-6 text-xs">
              {/* Interrupteur global mode maintenance */}
              <div className="p-4 rounded-2xl bg-amber-50/60 border border-amber-200/80 space-y-4">
                <div className="flex items-center justify-between gap-4">
                  <div>
                    <p className="font-black text-gray-900 text-sm">
                      Mode maintenance de la plateforme
                    </p>
                    <p className="text-gray-600 mt-0.5">
                      Affiche la page de maintenance à tous les utilisateurs et collaborateurs. Seuls les administrateurs gardent l’accès.
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={statusForm.maintenanceMode}
                    disabled={savingKey !== null}
                    onClick={handleToggleMaintenance}
                    className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                      statusForm.maintenanceMode ? 'bg-amber-500' : 'bg-gray-300'
                    }`}
                  >
                    <span
                      className={`inline-block h-5 w-5 transform rounded-full bg-white shadow transition-transform ${
                        statusForm.maintenanceMode ? 'translate-x-6' : 'translate-x-1'
                      }`}
                    />
                  </button>
                </div>

                <div>
                  <div className="flex items-center justify-between mb-1.5">
                    <label htmlFor="platform-maintenance-msg" className="font-bold text-gray-700">
                      Message affiché aux utilisateurs (texte brut uniquement)
                    </label>
                    <span
                      className={`text-[11px] font-bold ${
                        messageLength > 500 ? 'text-rose-600' : 'text-gray-400'
                      }`}
                    >
                      {messageLength} / 500
                    </span>
                  </div>
                  <textarea
                    id="platform-maintenance-msg"
                    rows={3}
                    maxLength={500}
                    disabled={savingKey !== null}
                    value={currentMessage}
                    onChange={(e) =>
                      setStatusForm((prev) =>
                        prev ? { ...prev, maintenanceMessage: e.target.value } : prev
                      )
                    }
                    placeholder="Ex. : Intervention technique en cours, retour prévu vers 22h00."
                    className="w-full px-4 py-2.5 rounded-2xl bg-white border border-gray-200 font-medium text-gray-900 focus:outline-none focus:ring-2 focus:ring-amber-500"
                  />
                  {messageDirty && (
                    <div className="mt-2 flex justify-end">
                      <button
                        type="button"
                        onClick={handleSaveMessage}
                        disabled={savingKey !== null}
                        className="px-4 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-white font-bold text-xs transition-colors disabled:opacity-50 cursor-pointer"
                      >
                        {savingKey === 'maintenanceMessage' ? 'Enregistrement...' : 'Enregistrer le message'}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {/* 4 interrupteurs de fonctionnalités (déclenchement immédiat au clic) */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {featureToggles.map((item) => {
                  const enabled = statusForm[item.key];
                  return (
                    <div
                      key={item.key}
                      className={`p-4 rounded-2xl border flex items-center justify-between gap-3 ${
                        enabled
                          ? 'bg-gray-50/70 border-gray-200'
                          : 'bg-rose-50/60 border-rose-200'
                      }`}
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <span className="font-black text-gray-900 text-xs">{item.label}</span>
                          <span
                            className={`px-2 py-0.5 rounded-full text-[10px] font-black ${
                              enabled
                                ? 'bg-emerald-100 text-emerald-800'
                                : 'bg-rose-100 text-rose-700'
                            }`}
                          >
                            {enabled ? 'Actif' : 'Coupé'}
                          </span>
                        </div>
                        <p className="text-[11px] text-gray-500 mt-1">{item.description}</p>
                      </div>
                      <button
                        type="button"
                        role="switch"
                        aria-checked={enabled}
                        disabled={savingKey !== null}
                        onClick={() => handleToggleFeature(item.key, item.label)}
                        className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-60 ${
                          enabled ? 'bg-emerald-600' : 'bg-rose-500'
                        }`}
                      >
                        <span
                          className={`inline-block h-4 w-4 transform rounded-full bg-white shadow transition-transform ${
                            enabled ? 'translate-x-6' : 'translate-x-1'
                          }`}
                        />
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

      {/* Formulaire des paramètres de la plateforme */}
      <div className="bg-white rounded-3xl p-6 sm:p-8 border border-gray-150 shadow-sm space-y-6">
        <div>
          <h3 className="text-xl font-black text-gray-900">Paramètres de la Plateforme</h3>
        </div>

        {settingsSavedMessage && (
          <div className="p-3.5 rounded-2xl bg-emerald-50 border border-emerald-200 text-emerald-800 text-xs font-bold flex items-center gap-2">
            <Check className="w-4 h-4 text-emerald-600" />
            <span>Paramètres enregistrés avec succès. Tous les calculs ont été actualisés.</span>
          </div>
        )}

        <form onSubmit={onSaveSettings} className="grid grid-cols-1 md:grid-cols-2 gap-5 text-xs">
          <div>
            <label className="font-bold text-gray-700 block mb-1.5">
              Commission Plateforme (%)
            </label>
            <input
              type="number"
              step="0.5"
              min="0"
              max="50"
              value={commissionRate}
              onChange={(e) => setCommissionRate(parseFloat(e.target.value) || 0)}
              className="w-full px-4 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
            <p className="text-[10px] text-gray-400 mt-1">
              Actuellement appliqué : {platformSettings?.commissionRate || 20}% sur chaque vente
            </p>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1.5">
              Frais de Validation Séquestre (%)
            </label>
            <input
              type="number"
              step="0.1"
              min="0"
              max="10"
              value={validationFeeRate}
              onChange={(e) => setValidationFeeRate(parseFloat(e.target.value) || 0)}
              className="w-full px-4 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
            <p className="text-[10px] text-gray-400 mt-1">
              Actuellement appliqué : {platformSettings?.validationFeeRate || 1}% pour la garantie Escrow
            </p>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1.5">
              Validité de l'offre directe chat (heures)
            </label>
            <input
              type="number"
              min="1"
              max="168"
              value={offerValidityHours}
              onChange={(e) => setOfferValidityHours(parseInt(e.target.value) || 24)}
              className="w-full px-4 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
            <p className="text-[10px] text-gray-400 mt-1">
              Délai d'acceptation de l'offre (défaut : 24h)
            </p>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1.5">
              Durée de réservation d'article (heures)
            </label>
            <input
              type="number"
              min="1"
              max="168"
              value={reservationDurationHours}
              onChange={(e) => setReservationDurationHours(parseInt(e.target.value) || 24)}
              className="w-full px-4 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
            <p className="text-[10px] text-gray-400 mt-1">
              Temps accordé pour payer après acceptation avant remise en vente (défaut : 24h)
            </p>
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1.5">Nom de la Marketplace</label>
            <input
              type="text"
              value={platformName}
              onChange={(e) => setPlatformName(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1.5">Devise</label>
            <input
              type="text"
              value={currency}
              onChange={(e) => setCurrency(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1.5">Email Support</label>
            <input
              type="email"
              value={supportEmail}
              onChange={(e) => setSupportEmail(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div>
            <label className="font-bold text-gray-700 block mb-1.5">Téléphone Support (+221...)</label>
            <input
              type="text"
              value={supportPhone}
              onChange={(e) => setSupportPhone(e.target.value)}
              className="w-full px-4 py-2.5 rounded-2xl bg-gray-50 border border-gray-200 font-bold text-gray-900 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div className="md:col-span-2 pt-2">
            <button
              type="submit"
              disabled={actionLoading}
              className="px-6 py-2.5 rounded-2xl bg-purple-700 text-white font-bold text-xs hover:bg-purple-800 transition-all shadow-md shadow-purple-700/20 disabled:opacity-50 cursor-pointer"
            >
              Enregistrer les Paramètres
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  DollarSign,
  ShieldCheck,
  ShoppingBag,
  Users,
  CheckCircle,
  ArrowRight,
  Clock,
  Truck,
  AlertTriangle,
} from 'lucide-react';
import { AdminDashboard, Order } from '../../../types';
import { InfoHoverButton } from './InfoHoverButton';

interface EasyOverviewSectionProps {
  dashboard: AdminDashboard | null;
  orders: Order[];
  pendingToCollect?: number;
  pendingSellerPayouts?: number;
  onNavigateTab: (tab: string) => void;
  onViewOrderDetail: (order: Order) => void;
  formatPrice: (amount?: number | null) => string;
  formatDate: (dateStr?: string) => string;
}

export const EasyOverviewSection: React.FC<EasyOverviewSectionProps> = ({
  dashboard,
  orders,
  pendingToCollect = 0,
  pendingSellerPayouts = 0,
  onNavigateTab,
  onViewOrderDetail,
  formatPrice,
  formatDate,
}) => {
  const pendingModeration = dashboard?.actionItems?.pendingModerationProducts || 0;
  const pendingReports = dashboard?.actionItems?.pendingReportsAndDisputes || 0;
  const disputedOrders = dashboard?.actionItems?.disputedOrders || 0;
  const deliveredAwaiting = dashboard?.actionItems?.deliveredAwaitingConfirmationOrders || 0;

  const totalUrgent =
    pendingToCollect +
    pendingSellerPayouts +
    pendingModeration +
    pendingReports +
    disputedOrders +
    deliveredAwaiting;

  const kpiCards = [
    {
      label: 'Total des ventes',
      value: formatPrice(dashboard?.totalTransactionsAmount),
      icon: <DollarSign className="w-5 h-5" />,
      iconBg: 'bg-purple-100 text-purple-700',
      valueColor: 'text-gray-900',
      borderHover: 'hover:border-purple-300',
      helpTitle: 'Total des ventes',
      helpText: 'Montant total des achats réalisés par les clients sur la plateforme.',
    },
    {
      label: 'Argent en sécurité',
      value: formatPrice(dashboard?.escrowLockedFunds?.value),
      icon: <ShieldCheck className="w-5 h-5" />,
      iconBg: 'bg-purple-50 text-purple-700',
      valueColor: 'text-emerald-700',
      borderHover: 'hover:border-purple-300',
      helpTitle: 'Fonds sous séquestre',
      helpText: 'Fonds protégés (Wave Business) en attente que les acheteurs confirment la réception de leurs colis.',
    },
    {
      label: 'Articles en boutique',
      value: String(dashboard?.totalProducts || 0),
      icon: <ShoppingBag className="w-5 h-5" />,
      iconBg: 'bg-purple-50 text-purple-700',
      valueColor: 'text-gray-900',
      borderHover: 'hover:border-purple-300',
      helpTitle: 'Articles en boutique',
      helpText: 'Vêtements, chaussures et accessoires enregistrés sur la plateforme.',
    },
    {
      label: 'Membres inscrits',
      value: String(dashboard?.totalUsers || 0),
      icon: <Users className="w-5 h-5" />,
      iconBg: 'bg-purple-50 text-purple-700',
      valueColor: 'text-gray-900',
      borderHover: 'hover:border-purple-300',
      helpTitle: 'Membres inscrits',
      helpText: 'Acheteurs, vendeurs et administrateurs enregistrés sur ReVibe FliP.',
    },
  ];

  return (
    <div className="space-y-4 animate-fadeIn">
      {/* 1. EN-TÊTE COMPACT & ORGANISÉ */}
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <h2 className="text-base sm:text-lg font-black text-gray-900">
            Accueil &amp; Chiffres
          </h2>
          <InfoHoverButton
            align="left"
            title="Vue d'ensemble simplifiée"
            text="Retrouvez vos chiffres clés, les tâches urgentes du jour et les dernières commandes. Survolez les boutons d'aide (?) pour afficher les explications."
          />
        </div>

        <div className="flex items-center gap-2">
          <span
            className={`text-xs font-bold px-2.5 py-1 rounded-xl border ${
              totalUrgent > 0
                ? 'bg-amber-50 text-amber-800 border-amber-200'
                : 'bg-emerald-50 text-emerald-700 border-emerald-200'
            }`}
          >
            {totalUrgent > 0 ? `${totalUrgent} action(s) à traiter` : 'Tout est à jour'}
          </span>
          <InfoHoverButton
            align="right"
            title="Fonctionnement en résumé"
            text="1. Un vendeur publie un vêtement • 2. L'acheteur paie (Wave / OM) • 3. L'argent reste bloqué en sécurité • 4. Le colis est livré • 5. L'acheteur confirme et le vendeur est payé."
          />
        </div>
      </div>

      {/* 2. LES 4 CHIFFRES CLÉS */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpiCards.map((card, idx) => (
          <div
            key={card.label}
            className={`bg-white rounded-2xl p-3.5 sm:p-5 border border-gray-200/80 shadow-xs transition-colors ${card.borderHover}`}
          >
            <div className="flex items-start justify-between gap-2 mb-2.5 sm:mb-3">
              <div className={`w-9 h-9 sm:w-10 sm:h-10 rounded-xl flex items-center justify-center ${card.iconBg}`}>
                {card.icon}
              </div>
              <InfoHoverButton
                align={idx % 2 === 0 ? 'left' : 'right'}
                title={card.helpTitle}
                text={card.helpText}
              />
            </div>
            <div className={`text-base sm:text-2xl font-black leading-tight break-words ${card.valueColor}`}>{card.value}</div>
            <div className="text-[11px] sm:text-xs font-bold text-gray-600 mt-1">{card.label}</div>
          </div>
        ))}
      </div>

      {/* 3. ACTIONS DU JOUR */}
      <div className="bg-white rounded-2xl p-5 border border-gray-200/80 shadow-xs space-y-3">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <span
              className={`w-2.5 h-2.5 rounded-full ${
                totalUrgent > 0 ? 'bg-amber-500' : 'bg-emerald-500'
              }`}
            />
            <h3 className="text-sm font-black text-gray-900">À faire aujourd&apos;hui</h3>
            <InfoHoverButton
              align="left"
              title="Actions prioritaires"
              text="Regroupe les annonces à valider, les réclamations ou litiges ouverts et les colis livrés en attente de validation."
            />
          </div>
        </div>

        {totalUrgent === 0 ? (
          <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center gap-2.5 text-emerald-800 text-xs font-bold">
            <CheckCircle className="w-4 h-4 text-emerald-600 shrink-0" />
            <span>Aucune action urgente en attente.</span>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {pendingToCollect > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-300 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('to_collect')}
                  className="flex items-center gap-3 text-left flex-1 cursor-pointer group"
                >
                  <span className="text-xl font-black text-amber-700">{pendingToCollect}</span>
                  <span className="text-xs font-bold text-gray-900 group-hover:text-amber-800">
                    Paiement(s) Wave à encaisser
                  </span>
                  <ArrowRight className="w-4 h-4 text-amber-600 ml-auto group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            )}

            {pendingSellerPayouts > 0 && (
              <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('payments')}
                  className="flex items-center gap-3 text-left flex-1 cursor-pointer group"
                >
                  <span className="text-xl font-black text-emerald-700">{pendingSellerPayouts}</span>
                  <span className="text-xs font-bold text-gray-900 group-hover:text-emerald-800">
                    Vendeur(s) à payer
                  </span>
                  <ArrowRight className="w-4 h-4 text-emerald-600 ml-auto group-hover:translate-x-0.5 transition-transform" />
                </button>
              </div>
            )}

            {pendingModeration > 0 && (
              <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('products')}
                  className="flex items-center gap-3 text-left flex-1 cursor-pointer group"
                >
                  <span className="text-xl font-black text-amber-700">{pendingModeration}</span>
                  <span className="text-xs font-bold text-gray-800 group-hover:text-amber-800">
                    Annonce(s) à vérifier
                  </span>
                  <ArrowRight className="w-4 h-4 text-amber-600 ml-auto group-hover:translate-x-0.5 transition-transform" />
                </button>
                <InfoHoverButton
                  align="right"
                  title="Vérification des annonces"
                  text="Articles en attente d'approbation avant d'être visibles sur le site."
                />
              </div>
            )}

            {(pendingReports > 0 || disputedOrders > 0) && (
              <div className="p-3.5 rounded-xl bg-rose-50 border border-rose-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('reports')}
                  className="flex items-center gap-3 text-left flex-1 cursor-pointer group"
                >
                  <span className="text-xl font-black text-rose-700">
                    {pendingReports + disputedOrders}
                  </span>
                  <span className="text-xs font-bold text-gray-800 group-hover:text-rose-800">
                    Signalement(s) à traiter
                  </span>
                  <ArrowRight className="w-4 h-4 text-rose-600 ml-auto group-hover:translate-x-0.5 transition-transform" />
                </button>
                <InfoHoverButton
                  align="right"
                  title="Litiges et réclamations"
                  text="Problèmes signalés par les acheteurs ou vendeurs nécessitant une décision."
                />
              </div>
            )}

            {deliveredAwaiting > 0 && (
              <div className="p-3.5 rounded-xl bg-purple-50 border border-purple-200 flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => onNavigateTab('orders')}
                  className="flex items-center gap-3 text-left flex-1 cursor-pointer group"
                >
                  <span className="text-xl font-black text-purple-700">{deliveredAwaiting}</span>
                  <span className="text-xs font-bold text-gray-800 group-hover:text-purple-800">
                    Colis livré(s)
                  </span>
                  <ArrowRight className="w-4 h-4 text-purple-600 ml-auto group-hover:translate-x-0.5 transition-transform" />
                </button>
                <InfoHoverButton
                  align="right"
                  title="Colis livrés"
                  text="Commandes livrées en attente de confirmation pour libérer les fonds au vendeur."
                />
              </div>
            )}
          </div>
        )}
      </div>

      {/* 4. DERNIÈRES COMMANDES EN TABLEAU SIMPLE */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        <div className="px-5 py-4 border-b border-gray-100 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <h3 className="text-sm font-black text-gray-900">Dernières commandes</h3>
            <InfoHoverButton
              align="left"
              title="Commandes récentes"
              text="Cliquez sur une ligne pour consulter le détail complet de la commande."
            />
          </div>
          <button
            type="button"
            onClick={() => onNavigateTab('orders')}
            className="text-xs font-bold text-purple-700 hover:text-purple-800 flex items-center gap-1 cursor-pointer"
          >
            <span>Voir toutes</span>
            <ArrowRight className="w-3.5 h-3.5" />
          </button>
        </div>

        {orders.length === 0 ? (
          <div className="text-center py-8 text-gray-400 text-xs">
            Aucune commande enregistrée pour le moment.
          </div>
        ) : (
          <>
            {/* Vue cartes mobile (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {orders.slice(0, 6).map((order) => {
                let badgeColor = 'bg-gray-100 text-gray-700';
                let badgeText = 'En attente';
                let icon = <Clock className="w-3 h-3" />;

                if (order.status === 'COMPLETED') {
                  badgeColor = 'bg-emerald-100 text-emerald-800';
                  badgeText = 'Terminée';
                  icon = <CheckCircle className="w-3 h-3" />;
                } else if (order.status === 'DISPUTED') {
                  badgeColor = 'bg-rose-100 text-rose-800';
                  badgeText = 'Litige';
                  icon = <AlertTriangle className="w-3 h-3" />;
                } else if (order.status === 'PAID_ESCROW_LOCKED') {
                  badgeColor = 'bg-purple-100 text-purple-800';
                  badgeText = 'Payée (Séquestre)';
                  icon = <ShieldCheck className="w-3 h-3" />;
                } else if (order.status === 'SHIPPED') {
                  badgeColor = 'bg-amber-100 text-amber-800';
                  badgeText = 'En livraison';
                  icon = <Truck className="w-3 h-3" />;
                } else if (order.status === 'DELIVERED') {
                  badgeColor = 'bg-emerald-50 text-emerald-700';
                  badgeText = 'Livrée';
                  icon = <CheckCircle className="w-3 h-3" />;
                }

                return (
                  <button
                    key={`mobile-overview-order-${order.id}`}
                    type="button"
                    onClick={() => onViewOrderDetail(order)}
                    className="w-full text-left p-4 hover:bg-purple-50/40 active:bg-purple-50 transition-colors cursor-pointer space-y-2"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-gray-900">
                          {order.orderNumber || order.id}
                        </p>
                        <p className="text-[11px] text-gray-400">{formatDate(order.createdAt)}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${badgeColor}`}
                      >
                        {icon}
                        <span>{badgeText}</span>
                      </span>
                    </div>
                    <p className="text-xs font-bold text-gray-800 truncate">
                      {order.productTitle || `Article ${order.productId}`}
                    </p>
                    <div className="flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-gray-600 truncate">
                        <strong className="text-gray-800">
                          {order.buyer?.fullName || order.buyer?.phone}
                        </strong>{' '}
                        &rarr; {order.seller?.fullName || order.seller?.phone}
                      </span>
                      <span className="font-black text-purple-700 shrink-0">
                        {formatPrice(order.totalAmount)}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>

            {/* Vue tableau desktop (>= md) */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Commande</th>
                  <th className="px-4 py-3">Article</th>
                  <th className="px-4 py-3">Acheteur / Vendeur</th>
                  <th className="px-4 py-3">Statut</th>
                  <th className="px-4 py-3 text-right">Montant</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {orders.slice(0, 6).map((order) => {
                  let badgeColor = 'bg-gray-100 text-gray-700';
                  let badgeText = 'En attente';
                  let icon = <Clock className="w-3 h-3" />;

                  if (order.status === 'COMPLETED') {
                    badgeColor = 'bg-emerald-100 text-emerald-800';
                    badgeText = 'Terminée';
                    icon = <CheckCircle className="w-3 h-3" />;
                  } else if (order.status === 'DISPUTED') {
                    badgeColor = 'bg-rose-100 text-rose-800';
                    badgeText = 'Litige';
                    icon = <AlertTriangle className="w-3 h-3" />;
                  } else if (order.status === 'PAID_ESCROW_LOCKED') {
                    badgeColor = 'bg-purple-100 text-purple-800';
                    badgeText = 'Payée (Séquestre)';
                    icon = <ShieldCheck className="w-3 h-3" />;
                  } else if (order.status === 'SHIPPED') {
                    badgeColor = 'bg-amber-100 text-amber-800';
                    badgeText = 'En livraison';
                    icon = <Truck className="w-3 h-3" />;
                  } else if (order.status === 'DELIVERED') {
                    badgeColor = 'bg-emerald-50 text-emerald-700';
                    badgeText = 'Livrée';
                    icon = <CheckCircle className="w-3 h-3" />;
                  }

                  return (
                    <tr
                      key={order.id}
                      onClick={() => onViewOrderDetail(order)}
                      className="hover:bg-purple-50/40 transition-colors cursor-pointer"
                    >
                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-black text-gray-900">
                          {order.orderNumber || order.id}
                        </div>
                        <div className="text-[11px] text-gray-400">
                          {formatDate(order.createdAt)}
                        </div>
                      </td>
                      <td className="px-4 py-3 font-bold text-gray-800 max-w-[200px] truncate">
                        {order.productTitle || `Article ${order.productId}`}
                      </td>
                      <td className="px-4 py-3 text-gray-600 whitespace-nowrap">
                        <span className="font-semibold text-gray-800">
                          {order.buyer?.fullName || order.buyer?.phone}
                        </span>
                        <span className="text-gray-400 mx-1">&rarr;</span>
                        <span>{order.seller?.fullName || order.seller?.phone}</span>
                      </td>
                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${badgeColor}`}
                        >
                          {icon}
                          <span>{badgeText}</span>
                        </span>
                      </td>
                      <td className="px-4 py-3 text-right font-black text-gray-900 whitespace-nowrap">
                        {formatPrice(order.totalAmount)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
};

import React, { useState } from 'react';
import {
  Truck,
  Package,
  Search,
  CheckCircle,
  AlertTriangle,
  Clock,
  Eye,
} from 'lucide-react';
import { Order } from '../../../types';
import { InfoHoverButton } from './InfoHoverButton';

interface EasyOrdersSectionProps {
  orders: Order[];
  onOpenDeliveryModal: (order: Order) => void;
  onViewOrderDetail: (order: Order) => void;
  formatPrice: (amount?: number | null) => string;
  formatDate: (dateStr?: string) => string;
}

export const EasyOrdersSection: React.FC<EasyOrdersSectionProps> = ({
  orders,
  onOpenDeliveryModal,
  onViewOrderDetail,
  formatPrice,
  formatDate,
}) => {
  const [filter, setFilter] = useState<'ALL' | 'PENDING' | 'IN_TRANSIT' | 'DELIVERED' | 'DISPUTED'>('ALL');
  const [search, setSearch] = useState('');

  const filteredOrders = orders.filter((o) => {
    const delivStatus = o.delivery?.status || o.deliveryStatus;
    let matchesStatus = true;
    if (filter === 'PENDING') matchesStatus = delivStatus === 'PENDING' && o.status !== 'DISPUTED';
    if (filter === 'IN_TRANSIT') {
      matchesStatus =
        delivStatus === 'IN_TRANSIT' || delivStatus === 'PICKED_UP' || delivStatus === 'OUT_FOR_DELIVERY';
    }
    if (filter === 'DELIVERED') matchesStatus = delivStatus === 'DELIVERED';
    if (filter === 'DISPUTED') matchesStatus = o.status === 'DISPUTED';

    const matchesSearch =
      search.trim() === '' ||
      (o.orderNumber && o.orderNumber.toLowerCase().includes(search.toLowerCase())) ||
      (o.buyer?.fullName && o.buyer.fullName.toLowerCase().includes(search.toLowerCase())) ||
      (o.buyer?.phone && o.buyer.phone.includes(search)) ||
      (o.seller?.fullName && o.seller.fullName.toLowerCase().includes(search.toLowerCase())) ||
      (o.productTitle && o.productTitle.toLowerCase().includes(search.toLowerCase()));

    return matchesStatus && matchesSearch;
  });

  return (
    <div className="space-y-3 animate-fadeIn">
      {/* 1. BARRE D'EN-TÊTE COMPACTE : TITRE + RECHERCHE + FILTRES */}
      <div className="bg-white rounded-2xl px-4 py-3 border border-gray-200/80 shadow-xs flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex items-center gap-2 shrink-0">
          <h2 className="text-base sm:text-lg font-black text-gray-900">
            Colis &amp; Livraisons
          </h2>
          <InfoHoverButton
            align="left"
            title="Suivi des colis et livraisons"
            text="Suivez l'avancement des commandes du vendeur jusqu'à l'acheteur. Cliquez sur une ligne pour voir le détail ou sur « Étape » pour mettre à jour la livraison."
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 flex-1 justify-end">
          <div className="relative w-full sm:w-80 lg:w-96">
            <Search className="w-4 h-4 text-gray-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher par commande, client, vendeur, vêtement..."
              className="w-full h-10 pl-10 pr-4 rounded-xl bg-gray-50 border border-gray-200 text-xs text-gray-800 placeholder-gray-400 focus:outline-none focus:ring-2 focus:ring-purple-600 focus:bg-white"
            />
          </div>

          <div className="flex flex-wrap items-center gap-1 bg-gray-100 p-0.5 rounded-xl text-xs font-bold">
            <button
              type="button"
              onClick={() => setFilter('ALL')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'ALL' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              Toutes ({orders.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter('PENDING')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'PENDING' ? 'bg-white text-amber-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              En attente
            </button>
            <button
              type="button"
              onClick={() => setFilter('IN_TRANSIT')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'IN_TRANSIT' ? 'bg-white text-purple-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              En route
            </button>
            <button
              type="button"
              onClick={() => setFilter('DELIVERED')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'DELIVERED' ? 'bg-white text-emerald-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              Livrées
            </button>
            <button
              type="button"
              onClick={() => setFilter('DISPUTED')}
              className={`px-2.5 py-1 rounded-lg transition-all cursor-pointer ${
                filter === 'DISPUTED' ? 'bg-white text-rose-700 shadow-xs' : 'text-gray-600'
              }`}
            >
              Litiges
            </button>
          </div>
        </div>
      </div>

      {/* 2. TABLEAU ORGANISÉ DES COLIS & LIVRAISONS */}
      <div className="bg-white rounded-2xl border border-gray-200/80 shadow-xs overflow-hidden">
        {filteredOrders.length === 0 ? (
          <div className="p-12 text-center">
            <Package className="w-10 h-10 text-gray-300 mx-auto mb-2" />
            <h4 className="text-sm font-bold text-gray-800">Aucune commande trouvée</h4>
          </div>
        ) : (
          <>
            {/* Vue cartes mobile (< md) */}
            <div className="md:hidden divide-y divide-gray-100">
              {filteredOrders.map((order) => {
                const delivStatus = order.delivery?.status || order.deliveryStatus;
                const isDelivered = delivStatus === 'DELIVERED';
                const isInTransit =
                  delivStatus === 'IN_TRANSIT' ||
                  delivStatus === 'PICKED_UP' ||
                  delivStatus === 'OUT_FOR_DELIVERY';
                const isDisputed = order.status === 'DISPUTED';

                let statusBadge = {
                  text: 'En préparation',
                  bg: 'bg-amber-100 text-amber-800',
                  icon: <Clock className="w-3 h-3" />,
                };
                if (isDisputed) {
                  statusBadge = {
                    text: 'Litige',
                    bg: 'bg-rose-100 text-rose-800',
                    icon: <AlertTriangle className="w-3 h-3" />,
                  };
                } else if (isDelivered) {
                  statusBadge = {
                    text: 'Livré',
                    bg: 'bg-emerald-100 text-emerald-800',
                    icon: <CheckCircle className="w-3 h-3" />,
                  };
                } else if (isInTransit) {
                  statusBadge = {
                    text: 'En route',
                    bg: 'bg-purple-100 text-purple-800',
                    icon: <Truck className="w-3 h-3" />,
                  };
                }

                return (
                  <div
                    key={`mobile-ord-${order.id}`}
                    onClick={() => onViewOrderDetail(order)}
                    className="p-4 space-y-2.5 hover:bg-purple-50/30 cursor-pointer"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs font-black text-gray-900">
                          {order.orderNumber || order.id}
                        </p>
                        <p className="text-[11px] text-gray-400">{formatDate(order.createdAt)}</p>
                      </div>
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[10px] font-bold shrink-0 ${statusBadge.bg}`}
                      >
                        {statusBadge.icon}
                        <span>{statusBadge.text}</span>
                      </span>
                    </div>

                    <div>
                      <p className="text-xs font-bold text-gray-900 truncate">
                        {order.productTitle || `Article ${order.productId}`}
                      </p>
                      <p className="text-[11px] text-gray-500 mt-0.5">
                        Acheteur : <strong className="text-gray-800">{order.buyer?.fullName || 'Acheteur'}</strong> ({order.buyer?.phone})
                      </p>
                      <p className="text-[11px] text-gray-500">
                        Vendeur : {order.seller?.fullName || 'Vendeur'} •{' '}
                        {order.deliveryMode === 'DIRECT_HANDOVER'
                          ? 'Main propre'
                          : order.deliveryCity || 'Livraison à domicile'}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1">
                      <div>
                        <span className="text-sm font-black text-purple-700">
                          {formatPrice(order.totalAmount)}
                        </span>
                        <span className="block text-[10px] text-gray-400">
                          {order.deliveryMode === 'DIRECT_HANDOVER'
                            ? 'Livraison : 0 FCFA'
                            : `Livraison : ${formatPrice(order.deliveryFee ?? 2000)}`}
                        </span>
                      </div>

                      <div
                        className="flex items-center gap-2"
                        onClick={(e) => e.stopPropagation()}
                      >
                        <button
                          type="button"
                          onClick={() => onViewOrderDetail(order)}
                          className="min-h-[40px] px-3 py-2 rounded-xl bg-gray-100 hover:bg-purple-100 text-gray-700 font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Eye className="w-4 h-4" />
                          <span>Détails</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onOpenDeliveryModal(order)}
                          className="min-h-[40px] px-3.5 py-2 rounded-xl bg-purple-700 hover:bg-purple-800 text-white font-bold text-xs inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Truck className="w-4 h-4" />
                          <span>Étape</span>
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Vue tableau desktop (>= md) */}
            <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-gray-50 border-b border-gray-150 text-[10px] font-black text-gray-500 uppercase tracking-wider">
                <tr>
                  <th className="px-4 py-3">Commande</th>
                  <th className="px-4 py-3">Article &amp; Mode</th>
                  <th className="px-4 py-3">Acheteur &amp; Vendeur</th>
                  <th className="px-4 py-3">Livraison</th>
                  <th className="px-4 py-3">Montant</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-100">
                {filteredOrders.map((order) => {
                  const delivStatus = order.delivery?.status || order.deliveryStatus;
                  const isDelivered = delivStatus === 'DELIVERED';
                  const isInTransit =
                    delivStatus === 'IN_TRANSIT' ||
                    delivStatus === 'PICKED_UP' ||
                    delivStatus === 'OUT_FOR_DELIVERY';
                  const isDisputed = order.status === 'DISPUTED';

                  let statusBadge = {
                    text: 'En préparation',
                    bg: 'bg-amber-100 text-amber-800',
                    icon: <Clock className="w-3 h-3" />,
                  };

                  if (isDisputed) {
                    statusBadge = {
                      text: 'Litige',
                      bg: 'bg-rose-100 text-rose-800',
                      icon: <AlertTriangle className="w-3 h-3" />,
                    };
                  } else if (isDelivered) {
                    statusBadge = {
                      text: 'Livré',
                      bg: 'bg-emerald-100 text-emerald-800',
                      icon: <CheckCircle className="w-3 h-3" />,
                    };
                  } else if (isInTransit) {
                    statusBadge = {
                      text: 'En route',
                      bg: 'bg-purple-100 text-purple-800',
                      icon: <Truck className="w-3 h-3" />,
                    };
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

                      <td className="px-4 py-3">
                        <div className="font-bold text-gray-900 max-w-[200px] truncate">
                          {order.productTitle || `Article ${order.productId}`}
                        </div>
                        <div className="text-[11px] text-gray-400">
                          {order.deliveryMode === 'DIRECT_HANDOVER'
                            ? 'Main propre'
                            : order.deliveryCity || 'Livraison à domicile'}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="text-gray-800 font-semibold">
                          {order.buyer?.fullName || 'Acheteur'}{' '}
                          <span className="text-gray-400 font-normal">
                            ({order.buyer?.phone})
                          </span>
                        </div>
                        <div className="text-[11px] text-gray-500">
                          Vendeur : {order.seller?.fullName || 'Vendeur'}
                        </div>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-bold ${statusBadge.bg}`}
                        >
                          {statusBadge.icon}
                          <span>{statusBadge.text}</span>
                        </span>
                      </td>

                      <td className="px-4 py-3 whitespace-nowrap">
                        <div className="font-black text-purple-700">
                          {formatPrice(order.totalAmount)}
                        </div>
                        <div className="text-[10px] text-gray-400">
                          {order.deliveryMode === 'DIRECT_HANDOVER'
                            ? 'Livraison : 0 FCFA'
                            : `Livraison : ${formatPrice(order.deliveryFee ?? 2000)}`}
                        </div>
                      </td>

                      <td className="px-4 py-3 text-right whitespace-nowrap">
                        <div
                          className="inline-flex items-center justify-end gap-1.5"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <button
                            type="button"
                            onClick={() => onViewOrderDetail(order)}
                            title="Voir les détails"
                            className="p-2 rounded-xl bg-gray-100 hover:bg-purple-100 text-gray-600 hover:text-purple-700 transition-colors cursor-pointer"
                          >
                            <Eye className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => onOpenDeliveryModal(order)}
                            className="px-3 py-1.5 rounded-xl bg-purple-100 hover:bg-purple-200 text-purple-800 font-bold inline-flex items-center gap-1.5 transition-colors cursor-pointer"
                          >
                            <Truck className="w-3.5 h-3.5" />
                            <span>Étape</span>
                          </button>
                        </div>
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

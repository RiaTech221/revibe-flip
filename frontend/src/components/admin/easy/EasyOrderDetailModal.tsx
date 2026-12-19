import React from 'react';
import { createPortal } from 'react-dom';
import { X, Truck, MapPin, Phone, User as UserIcon, CreditCard, Package } from 'lucide-react';
import { Order } from '../../../types';
import { useModalDismiss } from '../../../hooks/useModalDismiss';

interface EasyOrderDetailModalProps {
  order: Order | null;
  onClose: () => void;
  onOpenDeliveryModal: (order: Order) => void;
  formatPrice: (amount?: number | null) => string;
  formatDate: (dateStr?: string) => string;
}

export const EasyOrderDetailModal: React.FC<EasyOrderDetailModalProps> = ({
  order,
  onClose,
  onOpenDeliveryModal,
  formatPrice,
  formatDate,
}) => {
  useModalDismiss(Boolean(order), onClose);
  if (!order || typeof document === 'undefined') return null;

  const delivStatus = order.delivery?.status || order.deliveryStatus || 'PENDING';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      className="fixed inset-0 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4 z-50 animate-fadeIn"
      onClick={onClose}
    >
      <div
        className="bg-white rounded-3xl max-w-2xl w-full p-6 sm:p-7 border border-gray-200 shadow-2xl max-h-[90vh] overflow-y-auto space-y-5"
        onClick={(e) => e.stopPropagation()}
      >
        {/* En-tête */}
        <div className="flex items-start justify-between gap-3 border-b border-gray-100 pb-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-purple-100 text-purple-700 flex items-center justify-center shrink-0">
              <Package className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-black text-gray-900">
                Commande {order.orderNumber || order.id}
              </h3>
              <p className="text-xs text-gray-500">
                Passée le {formatDate(order.createdAt)} &bull; Statut :{' '}
                <strong className="text-gray-800">{order.status}</strong>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100 cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Article concerné */}
        <div className="flex items-center gap-4 p-4 rounded-2xl bg-gray-50 border border-gray-150">
          {order.productImageUrl ? (
            <img
              src={order.productImageUrl}
              alt={order.productTitle}
              className="w-16 h-16 rounded-xl object-cover border border-gray-200 shrink-0"
            />
          ) : (
            <div className="w-16 h-16 rounded-xl bg-purple-100 text-purple-600 flex items-center justify-center shrink-0">
              <Package className="w-6 h-6" />
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h4 className="text-sm font-black text-gray-900 truncate">
              {order.productTitle || `Article ${order.productId}`}
            </h4>
            <p className="text-xs text-gray-500 mt-0.5">
              Mode :{' '}
              <strong className="text-gray-800">
                {order.deliveryMode === 'DIRECT_HANDOVER'
                  ? 'Remise en main propre'
                  : 'Livraison à domicile'}
              </strong>
            </p>
          </div>
          <div className="text-right shrink-0">
            <div className="text-base font-black text-purple-700">
              {formatPrice(order.totalAmount)}
            </div>
            <div className="text-[11px] text-gray-400">Total payé</div>
          </div>
        </div>

        {/* Acheteur & Vendeur */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="p-4 rounded-2xl border border-gray-150 bg-white space-y-1.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-purple-600" />
              <span>Acheteur</span>
            </div>
            <div className="font-bold text-gray-900">
              {order.buyer?.fullName || 'Client'}
            </div>
            <div className="text-gray-500 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-gray-400" />
              <span>{order.buyer?.phone || '-'}</span>
            </div>
          </div>

          <div className="p-4 rounded-2xl border border-gray-150 bg-white space-y-1.5">
            <div className="text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <UserIcon className="w-3.5 h-3.5 text-purple-600" />
              <span>Vendeur</span>
            </div>
            <div className="font-bold text-gray-900">
              {order.seller?.fullName || 'Vendeur'}
            </div>
            <div className="text-gray-500 flex items-center gap-1.5">
              <Phone className="w-3.5 h-3.5 text-gray-400" />
              <span>{order.seller?.phone || '-'}</span>
            </div>
          </div>
        </div>

        {/* Détails financiers */}
        <div className="p-4 rounded-2xl border border-gray-150 bg-gray-50/70 space-y-2 text-xs">
          <div className="text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5 mb-1">
            <CreditCard className="w-3.5 h-3.5 text-emerald-600" />
            <span>Répartition financière</span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div>
              <span className="text-gray-500 block">Prix article</span>
              <strong className="text-gray-900">{formatPrice(order.agreedPrice ?? order.itemPrice)}</strong>
            </div>
            <div>
              <span className="text-gray-500 block">Frais livraison</span>
              <strong className="text-gray-900">{formatPrice(order.deliveryFee)}</strong>
            </div>
            <div>
              <span className="text-gray-500 block">Commission</span>
              <strong className="text-purple-700">{formatPrice(order.platformCommission)}</strong>
            </div>
            <div>
              <span className="text-gray-500 block">Net vendeur</span>
              <strong className="text-emerald-700">{formatPrice(order.sellerPayout)}</strong>
            </div>
          </div>
        </div>

        {/* Livraison */}
        <div className="p-4 rounded-2xl border border-gray-150 bg-white space-y-2 text-xs">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-black uppercase tracking-wider text-gray-400 flex items-center gap-1.5">
              <Truck className="w-3.5 h-3.5 text-purple-600" />
              <span>Livraison ({delivStatus})</span>
            </span>
            {order.delivery?.trackingNumber && (
              <span className="px-2.5 py-0.5 rounded-lg bg-gray-100 text-gray-700 font-mono text-[11px]">
                {order.delivery.trackingNumber}
              </span>
            )}
          </div>

          <div className="flex items-start gap-2 text-gray-600">
            <MapPin className="w-4 h-4 text-gray-400 shrink-0 mt-0.5" />
            <span>
              {order.deliveryAddress
                ? `${order.deliveryAddress}, ${order.deliveryCity || 'Dakar'}`
                : order.deliveryCity || 'Adresse non renseignée'}
              {order.deliveryPhone ? ` • Tél : ${order.deliveryPhone}` : ''}
            </span>
          </div>

          {(order.delivery?.notes || order.deliveryNotes) && (
            <p className="text-gray-500 bg-gray-50 p-2.5 rounded-xl border border-gray-100">
              Note : {order.delivery?.notes || order.deliveryNotes}
            </p>
          )}
        </div>

        {/* Pied de modale */}
        <div className="flex items-center justify-end gap-2 pt-2 border-t border-gray-100">
          <button
            type="button"
            onClick={onClose}
            className="px-4 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-xs font-bold cursor-pointer"
          >
            Fermer
          </button>
          <button
            type="button"
            onClick={() => {
              onClose();
              onOpenDeliveryModal(order);
            }}
            className="px-4 py-2.5 rounded-xl bg-purple-700 hover:bg-purple-800 text-white text-xs font-black flex items-center gap-2 cursor-pointer"
          >
            <Truck className="w-4 h-4" />
            <span>Mettre à jour la livraison</span>
          </button>
        </div>
      </div>
    </div>,
    document.body
  );
};

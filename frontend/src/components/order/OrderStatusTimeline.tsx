/**
 * Composant Suivi de Commande : OrderStatusTimeline
 * 
 * Affiche une section spécifique du suivi de commande, séquestre ou avis (OrderStatusTimeline).
 */

import React from 'react';
import { CheckCircle2, Clock, Truck, Package, Handshake, ShieldCheck, XCircle } from 'lucide-react';
import { Order } from '../../types';
import { deliverySteps } from '../../utils/deliverySteps';

interface OrderStatusTimelineProps {
  order: Order;
}

function getStepIcon(key: string) {
  switch (key) {
    case 'PENDING':
    case 'PAYMENT_SECURED':
      return ShieldCheck;
    case 'PICKED_UP':
      return Package;
    case 'IN_TRANSIT':
    case 'OUT_FOR_DELIVERY':
      return Truck;
    case 'HANDOVER_AGREED':
      return Handshake;
    case 'DELIVERED':
    case 'RECEIPT_CONFIRMED':
      return CheckCircle2;
    default:
      return Clock;
  }
}

export const OrderStatusTimeline: React.FC<OrderStatusTimelineProps> = ({ order }) => {
  const resolvedDeliveryStatus = order.delivery?.status ?? order.deliveryStatus;
  const { steps, currentIndex, isCancelled } = deliverySteps(
    resolvedDeliveryStatus,
    order.deliveryMode,
    order.status
  );

  if (isCancelled) {
    return (
      <div className="bg-rose-50/70 rounded-3xl p-6 border border-rose-200 shadow-xs flex items-center gap-4">
        <div className="w-11 h-11 rounded-2xl bg-rose-600 text-white flex items-center justify-center shrink-0">
          <XCircle className="w-6 h-6" />
        </div>
        <div>
          <h3 className="text-sm font-black text-rose-950">
            {order.status === 'EXPIRED' ? 'Réservation expirée' : 'Commande annulée'}
          </h3>
          <p className="text-xs text-rose-800 mt-0.5">
            {order.payment?.status === 'FAILED'
              ? "Le paiement n'a pas abouti. La commande a été annulée et l'article est de nouveau disponible dans le catalogue."
              : "Cette commande a été annulée et l'article a été remis en vente."}
          </p>
        </div>
      </div>
    );
  }

  const gridColsClass = steps.length === 3 ? 'sm:grid-cols-3' : 'sm:grid-cols-5';

  return (
    <div className="bg-white rounded-3xl p-6 border border-gray-150 shadow-xs space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-sm font-black text-gray-900 tracking-tight">
          {order.deliveryMode === 'DIRECT_HANDOVER'
            ? 'Suivi de la remise en main propre'
            : 'Suivi de livraison'}
        </h3>
        <span className="text-[11px] font-bold text-purple-700 bg-purple-50 px-2.5 py-0.5 rounded-full">
          Étape {currentIndex + 1}/{steps.length}
        </span>
      </div>

      <ol className={`grid grid-cols-1 ${gridColsClass} gap-4 relative`}>
        {steps.map((step, idx) => {
          const Icon = getStepIcon(step.key);
          const isCompleted = idx < currentIndex || (idx === steps.length - 1 && currentIndex === idx);
          const isCurrent = idx === currentIndex && !isCompleted;

          return (
            <li
              key={step.key}
              aria-current={idx === currentIndex ? 'step' : undefined}
              className="flex sm:flex-col items-center sm:text-center gap-3 sm:gap-2 relative"
            >
              <div
                className={`w-10 h-10 rounded-2xl flex items-center justify-center font-bold text-xs transition-colors shrink-0 z-10 ${
                  isCompleted
                    ? 'bg-emerald-600 text-white shadow-md shadow-emerald-600/20'
                    : isCurrent
                    ? 'bg-purple-700 text-white shadow-md shadow-purple-700/20'
                    : 'bg-gray-100 text-gray-400'
                }`}
              >
                <Icon className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <h4
                  className={`text-xs font-bold leading-snug ${
                    isCompleted || isCurrent ? 'text-gray-900' : 'text-gray-400'
                  }`}
                >
                  {step.label}
                </h4>
              </div>
            </li>
          );
        })}
      </ol>
    </div>
  );
};

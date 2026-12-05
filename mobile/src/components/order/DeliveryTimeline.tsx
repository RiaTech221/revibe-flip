/**
 * Frise Chronologique de Livraison ReVibe FliP Mobile
 * 
 * Composant visuel représentant les étapes successives d'une commande (Création, Paiement sous séquestre, Expédition, Réception, Clôture).
 */

import React from 'react';
import { View, Text, StyleSheet } from 'react-native';
import { CheckCircle2, Clock, XCircle } from 'lucide-react-native';
import { DeliveryMode, DeliveryStatus } from '../../types';
import { colors } from '../../theme/colors';
import { deliverySteps } from '../../utils/deliverySteps';

interface DeliveryTimelineProps {
  status: DeliveryStatus | string;
  deliveryMode?: DeliveryMode | string;
  orderStatus?: string;
}

export const DeliveryTimeline: React.FC<DeliveryTimelineProps> = ({
  status,
  deliveryMode,
  orderStatus,
}) => {
  const { steps, currentIndex, isCancelled } = deliverySteps(status, deliveryMode, orderStatus);

  if (isCancelled) {
    return (
      <View style={[styles.container, styles.cancelledBox]}>
        <XCircle size={20} color={colors.danger} />
        <Text style={styles.cancelledText}>
          {orderStatus === 'EXPIRED' ? 'Réservation expirée' : 'Livraison annulée'}
        </Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      <View style={styles.headerRow}>
        <Text style={styles.sectionTitle}>
          {deliveryMode === 'DIRECT_HANDOVER'
            ? 'Suivi de la remise en main propre'
            : 'Suivi de livraison'}
        </Text>
        <Text style={styles.stepCounter}>
          {currentIndex + 1}/{steps.length}
        </Text>
      </View>
      <View style={styles.timeline}>
        {steps.map((step, idx) => {
          const isDone = idx <= currentIndex;
          const isCurrent = idx === currentIndex;

          return (
            <View key={step.key} style={styles.stepRow}>
              <View style={styles.indicatorCol}>
                <View
                  style={[
                    styles.circle,
                    isDone ? styles.circleDone : styles.circlePending,
                    isCurrent && styles.circleCurrent,
                  ]}
                >
                  {isDone ? (
                    <CheckCircle2 size={16} color="#ffffff" />
                  ) : (
                    <Clock size={14} color={colors.textSecondary} />
                  )}
                </View>
                {idx < steps.length - 1 && (
                  <View
                    style={[
                      styles.connectorLine,
                      idx < currentIndex ? styles.connectorDone : styles.connectorPending,
                    ]}
                  />
                )}
              </View>

              <View style={styles.contentCol}>
                <Text
                  style={[
                    styles.stepLabel,
                    isDone ? styles.stepLabelDone : styles.stepLabelPending,
                  ]}
                >
                  {step.label}
                </Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    backgroundColor: colors.surface,
    borderRadius: 14,
    padding: 18,
    marginVertical: 12,
    borderWidth: 1,
    borderColor: colors.border,
  },
  cancelledBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.dangerLight,
    borderColor: '#FECACA',
  },
  cancelledText: {
    fontSize: 14,
    fontWeight: '700',
    color: colors.danger,
  },
  headerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 16,
  },
  sectionTitle: {
    fontSize: 16,
    fontWeight: '700',
    color: colors.textPrimary,
  },
  stepCounter: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: 10,
  },
  timeline: {
    paddingLeft: 4,
  },
  stepRow: {
    flexDirection: 'row',
    minHeight: 44,
  },
  indicatorCol: {
    alignItems: 'center',
    width: 30,
  },
  circle: {
    width: 24,
    height: 24,
    borderRadius: 12,
    alignItems: 'center',
    justifyContent: 'center',
  },
  circleDone: {
    backgroundColor: colors.success,
  },
  circlePending: {
    backgroundColor: '#E5E7EB',
  },
  circleCurrent: {
    borderWidth: 2,
    borderColor: colors.primary,
  },
  connectorLine: {
    width: 2,
    flex: 1,
    marginVertical: 4,
  },
  connectorDone: {
    backgroundColor: colors.success,
  },
  connectorPending: {
    backgroundColor: '#E5E7EB',
  },
  contentCol: {
    flex: 1,
    paddingLeft: 12,
    paddingBottom: 14,
    justifyContent: 'center',
  },
  stepLabel: {
    fontSize: 14,
    fontWeight: '600',
  },
  stepLabelDone: {
    color: colors.textPrimary,
  },
  stepLabelPending: {
    color: colors.textSecondary,
  },
});

export default DeliveryTimeline;

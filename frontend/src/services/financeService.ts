import api from './httpClient';
import {
  AdminPayment,
  CommissionSummary,
  DisputeDecisionType,
  DisputeItem,
  FinanceDashboard,
  FinancialOperationItem,
  OrderFundTracking,
  ReconciliationAnomalyItem,
  ReconciliationBatchItem,
  RefundItem,
  SellerPayoutItem,
} from '../types';

export interface WaveStatementLineInput {
  direction: 'INBOUND_PAYMENT' | 'OUTBOUND_PAYOUT' | 'REFUND_OUTBOUND';
  waveReference: string;
  amount: number;
  counterpartyPhone?: string;
  transactionDate?: string;
  orderNumberHint?: string;
}

export const financeApi = {
  getDashboard: () =>
    api.get<{ success: boolean; data: FinanceDashboard }>('/finance/dashboard'),

  updateWaveBalance: (waveReportedBalance: number, notes?: string) =>
    api.put<{ success: boolean; data: FinanceDashboard }>('/finance/wave-balance', {
      waveReportedBalance,
      notes,
    }),

  getFundsTracking: (stage: string = 'ALL') =>
    api.get<{ success: boolean; data: OrderFundTracking[] }>('/finance/funds-tracking', {
      params: { stage },
    }),

  getCommissions: () =>
    api.get<{ success: boolean; data: CommissionSummary }>('/finance/commissions'),

  // Paiements Wave manuels
  getPayments: (params?: { status?: string; query?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: { content: AdminPayment[]; totalElements: number; totalPages: number } }>(
      '/finance/payments',
      { params }
    ),

  verifyPaymentFunds: (
    paymentId: number,
    payload?: { message?: string; verifiedWaveReference?: string; collectedAmount?: number }
  ) =>
    api.post<{ success: boolean; data: AdminPayment }>(`/finance/payments/${paymentId}/verify-funds`, payload || {}),

  confirmPayment: (
    paymentId: number,
    payload?: { message?: string; verifiedWaveReference?: string; collectedAmount?: number }
  ) =>
    api.post<{ success: boolean; data: AdminPayment }>(`/finance/payments/${paymentId}/confirm`, payload || {}),

  rejectPayment: (paymentId: number, payload: { message: string }) =>
    api.post<{ success: boolean; data: AdminPayment }>(`/finance/payments/${paymentId}/reject`, payload),

  requestPaymentInfo: (paymentId: number, payload: { message: string }) =>
    api.post<{ success: boolean; data: AdminPayment }>(`/finance/payments/${paymentId}/request-info`, payload),

  // Reversements vendeurs
  getPayouts: (params?: { status?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: { content: SellerPayoutItem[]; totalElements: number; totalPages: number } }>(
      '/finance/payouts',
      { params }
    ),

  completePayout: (
    payoutId: number,
    payload: {
      amountSent: number;
      waveTransferReference?: string;
      transferDate?: string;
      beneficiaryName: string;
      beneficiaryPhone: string;
      proofImageUrl?: string;
      notes?: string;
      transferVerified: boolean;
    }
  ) => api.post<{ success: boolean; data: SellerPayoutItem }>(`/finance/payouts/${payoutId}/complete`, payload),

  // Litiges
  getDisputes: (params?: { status?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: { content: DisputeItem[]; totalElements: number; totalPages: number } }>(
      '/finance/disputes',
      { params }
    ),

  getDisputeDetail: (disputeId: number) =>
    api.get<{ success: boolean; data: DisputeItem }>(`/finance/disputes/${disputeId}`),

  decideDispute: (disputeId: number, payload: { decision: DisputeDecisionType; justification: string }) =>
    api.post<{ success: boolean; data: DisputeItem }>(`/finance/disputes/${disputeId}/decide`, payload),

  // Remboursements
  getRefunds: (params?: { status?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: { content: RefundItem[]; totalElements: number; totalPages: number } }>(
      '/finance/refunds',
      { params }
    ),

  authorizeRefund: (payload: { orderId: number; reason: string; disputeId?: number }) =>
    api.post<{ success: boolean; data: RefundItem }>('/finance/refunds/authorize', payload),

  prepareRefund: (refundId: number) =>
    api.post<{ success: boolean; data: RefundItem }>(`/finance/refunds/${refundId}/prepare`, {}),

  completeRefund: (
    refundId: number,
    payload: {
      waveRefundReference: string;
      amount: number;
      refundDate?: string;
      reason?: string;
      proofImageUrl?: string;
      notes?: string;
      refundVerified: boolean;
    }
  ) => api.post<{ success: boolean; data: RefundItem }>(`/finance/refunds/${refundId}/complete`, payload),

  // Journal financier immuable
  getJournal: (params?: { type?: string; query?: string; page?: number; size?: number }) =>
    api.get<{ success: boolean; data: { content: FinancialOperationItem[]; totalElements: number; totalPages: number } }>(
      '/finance/journal',
      { params }
    ),

  createCorrection: (payload: {
    correctsOperationId?: number;
    orderNumber?: string;
    amount: number;
    waveReference?: string;
    justification: string;
    description?: string;
  }) => api.post<{ success: boolean; data: FinancialOperationItem }>('/finance/journal/corrections', payload),

  exportJournalCsv: () =>
    api.get<Blob>('/finance/journal/export', { responseType: 'blob' }),

  // Rapprochement Wave Business
  runReconciliation: (payload: {
    periodStart?: string;
    periodEnd?: string;
    waveReportedBalance?: number;
    notes?: string;
    lines: WaveStatementLineInput[];
  }) => api.post<{ success: boolean; data: ReconciliationBatchItem }>('/finance/reconciliation/run', payload),

  getReconciliationBatches: () =>
    api.get<{ success: boolean; data: ReconciliationBatchItem[] }>('/finance/reconciliation/batches'),

  getReconciliationAnomalies: (status?: string) =>
    api.get<{ success: boolean; data: ReconciliationAnomalyItem[] }>('/finance/reconciliation/anomalies', {
      params: status ? { status } : {},
    }),

  resolveAnomaly: (
    anomalyId: number,
    payload: { status: 'RESOLVED' | 'IGNORED'; resolutionNotes: string }
  ) => api.post<{ success: boolean; data: ReconciliationAnomalyItem }>(`/finance/reconciliation/anomalies/${anomalyId}/resolve`, payload),
};

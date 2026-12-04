import { download, request, type Query } from '../client'
import type {
  Balance,
  FinancialTransaction,
  OrganizerBalanceRow,
  Page,
  PayoutAccount,
  PayoutAccountInput,
  PayoutRequest,
  PlatformSettings,
} from '../types'

export const organizerFinanceApi = {
  balance: () => request<Balance>('organizer/balance/'),
  transactions: (filters: Query = {}) => request<Page<FinancialTransaction>>('organizer/transactions/', { query: filters }),
  payoutAccounts: () => request<Page<PayoutAccount>>('organizer/payout-accounts/', { query: { page_size: 100 } }),
  createPayoutAccount: (data: PayoutAccountInput) =>
    request<PayoutAccount>('organizer/payout-accounts/', { method: 'POST', body: data }),
  updatePayoutAccount: (id: number, data: Partial<PayoutAccountInput>) =>
    request<PayoutAccount>(`organizer/payout-accounts/${id}/`, { method: 'PATCH', body: data }),
  payouts: (filters: Query = {}) => request<Page<PayoutRequest>>('organizer/payouts/', { query: filters }),
  requestPayout: (payout_account: number, amount: string) =>
    request<PayoutRequest>('organizer/payouts/', { method: 'POST', body: { payout_account, amount } }),
  cancelPayout: (id: number) => request<PayoutRequest>(`organizer/payouts/${id}/cancel/`, { method: 'POST' }),
}

export const adminFinanceApi = {
  payouts: (filters: Query = {}) => request<Page<PayoutRequest>>('admin/payouts/', { query: filters }),
  approvePayout: (id: number, notes: string) =>
    request<PayoutRequest>(`admin/payouts/${id}/approve/`, { method: 'POST', body: { notes } }),
  rejectPayout: (id: number, notes: string) =>
    request<PayoutRequest>(`admin/payouts/${id}/reject/`, { method: 'POST', body: { notes } }),
  transactions: (filters: Query = {}) => request<Page<FinancialTransaction>>('admin/transactions/', { query: filters }),
  balances: (filters: Query = {}) => request<Page<OrganizerBalanceRow>>('admin/organizer-balances/', { query: filters }),
  settings: () => request<PlatformSettings>('admin/settings/'),
  updateSettings: (data: Partial<PlatformSettings>) =>
    request<PlatformSettings>('admin/settings/', { method: 'PATCH', body: data }),
}

export const reportsApi = {
  sales: (filters: Query = {}) => download('reports/sales/', 'sales-report.csv', filters),
  transactions: (filters: Query = {}) => download('reports/transactions/', 'ledger.csv', filters),
}

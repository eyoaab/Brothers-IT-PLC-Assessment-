import { request, type Query } from '../client'
import type { Page, PointOfSaleAccount, PointOfSaleAccountInput, ScannerAccount, ScannerAccountInput } from '../types'

export type StaffKind = 'pos' | 'scanner'
export type StaffAccount = PointOfSaleAccount | ScannerAccount
export type StaffInput = PointOfSaleAccountInput | ScannerAccountInput

const base = (kind: StaffKind) => (kind === 'pos' ? 'organizer/pos-accounts/' : 'organizer/scanner-accounts/')

export const staffApi = {
  list: (kind: StaffKind, filters: Query = {}) => request<Page<StaffAccount>>(base(kind), { query: filters }),
  create: (kind: StaffKind, data: StaffInput) => request<StaffAccount>(base(kind), { method: 'POST', body: data }),
  update: (kind: StaffKind, id: number, data: Partial<StaffInput>) =>
    request<StaffAccount>(`${base(kind)}${id}/`, { method: 'PATCH', body: data }),
}

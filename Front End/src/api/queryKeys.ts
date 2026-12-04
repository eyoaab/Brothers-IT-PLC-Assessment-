import type { Query } from './client'

/**
 * Query keys in one place so mutations invalidate exactly what they change.
 * Each domain has a root key; invalidating it refreshes every list and detail.
 */
export const queryKeys = {
  dashboard: ['dashboard'] as const,
  events: {
    all: ['events'] as const,
    list: (filters: Query) => ['events', 'list', filters] as const,
    detail: (id: number) => ['events', 'detail', id] as const,
    ticketTypes: (id: number) => ['events', 'ticket-types', id] as const,
    stats: (id: number) => ['events', 'stats', id] as const,
  },
  bookings: {
    all: ['bookings'] as const,
    list: (filters: Query) => ['bookings', 'list', filters] as const,
    detail: (id: number) => ['bookings', 'detail', id] as const,
  },
  payments: ['payments'] as const,
  tickets: {
    all: ['tickets'] as const,
    list: (filters: Query) => ['tickets', 'list', filters] as const,
    detail: (id: number) => ['tickets', 'detail', id] as const,
  },
  checkIns: (filters: Query) => ['check-ins', filters] as const,
  pos: {
    events: ['pos', 'events'] as const,
    sales: (filters: Query) => ['pos', 'sales', filters] as const,
  },
  scanner: { events: ['scanner', 'events'] as const },
  staff: (kind: string, filters: Query = {}) => ['staff', kind, filters] as const,
  finance: {
    all: ['finance'] as const,
    balance: ['finance', 'balance'] as const,
    transactions: (scope: string, filters: Query) => ['finance', 'transactions', scope, filters] as const,
    payoutAccounts: ['finance', 'payout-accounts'] as const,
    payouts: (scope: string, filters: Query) => ['finance', 'payouts', scope, filters] as const,
    balances: (filters: Query) => ['finance', 'balances', filters] as const,
    settings: ['finance', 'settings'] as const,
  },
  admin: {
    organizers: (filters: Query) => ['admin', 'organizers', filters] as const,
    users: (filters: Query) => ['admin', 'users', filters] as const,
  },
  organizerProfile: ['organizer-profile'] as const,
}

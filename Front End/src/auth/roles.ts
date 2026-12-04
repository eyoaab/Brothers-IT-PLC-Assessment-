import type { Role } from '@/api'

export const ROLE_LABELS: Record<Role, string> = {
  admin: 'Administrator',
  organizer: 'Organizer',
  attendee: 'Attendee',
  pos: 'Point of sale',
  scanner: 'Scanner',
}

export interface NavItem {
  to: string
  label: string
  icon: IconName
  end?: boolean
}

export type IconName =
  | 'home'
  | 'calendar'
  | 'ticket'
  | 'receipt'
  | 'users'
  | 'wallet'
  | 'chart'
  | 'settings'
  | 'scan'
  | 'cash'
  | 'check'
  | 'user'
  | 'building'

const dashboard: NavItem = { to: '/app', label: 'Dashboard', icon: 'home', end: true }

/** Navigation per role. The backend enforces every permission; this only decides what to show. */
export const NAVIGATION: Record<Role, NavItem[]> = {
  attendee: [
    dashboard,
    { to: '/', label: 'Browse events', icon: 'calendar', end: true },
    { to: '/app/bookings', label: 'My bookings', icon: 'receipt' },
    { to: '/app/tickets', label: 'My tickets', icon: 'ticket' },
  ],
  organizer: [
    dashboard,
    { to: '/app/events', label: 'Events', icon: 'calendar' },
    { to: '/app/sales', label: 'Sales', icon: 'receipt' },
    { to: '/app/staff', label: 'Staff accounts', icon: 'users' },
    { to: '/app/finance', label: 'Finance', icon: 'chart' },
    { to: '/app/payouts', label: 'Payouts', icon: 'wallet' },
  ],
  admin: [
    dashboard,
    { to: '/app/events', label: 'Events', icon: 'calendar' },
    { to: '/app/sales', label: 'Sales', icon: 'receipt' },
    { to: '/app/admin/organizers', label: 'Organizers', icon: 'building' },
    { to: '/app/admin/users', label: 'Users', icon: 'users' },
    { to: '/app/admin/payouts', label: 'Payouts', icon: 'wallet' },
    { to: '/app/admin/finance', label: 'Finance', icon: 'chart' },
    { to: '/app/admin/settings', label: 'Platform settings', icon: 'settings' },
  ],
  pos: [
    dashboard,
    { to: '/app/pos/sell', label: 'Sell tickets', icon: 'cash' },
    { to: '/app/pos/sales', label: 'My sales', icon: 'receipt' },
  ],
  scanner: [
    dashboard,
    { to: '/app/scan', label: 'Scan tickets', icon: 'scan' },
    { to: '/app/check-ins', label: 'Attendance', icon: 'check' },
  ],
}

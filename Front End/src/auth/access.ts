import { matchPath } from 'react-router-dom'
import type { Role } from '@/api'

const ALL: Role[] = ['attendee', 'organizer', 'admin', 'pos', 'scanner']
const MANAGERS: Role[] = ['organizer', 'admin']

/**
 * Which roles may open each signed-in screen. The route table and the
 * post-sign-in redirect both read this, so they cannot disagree. Order does
 * not matter: patterns are matched exactly. The backend still authorizes every
 * request; this only decides what the interface offers.
 */
export const SCREEN_ROLES = {
  '/app': ALL,
  '/app/profile': ALL,

  '/app/bookings': ['attendee'],
  '/app/bookings/:id': ['attendee', 'organizer', 'admin', 'pos'],
  '/app/tickets': ['attendee'],
  '/app/tickets/:id': ALL,

  '/app/events': MANAGERS,
  '/app/events/new': ['organizer'],
  '/app/events/:id': MANAGERS,
  '/app/events/:id/edit': ['organizer'],
  '/app/sales': MANAGERS,
  '/app/staff': ['organizer'],
  '/app/finance': ['organizer'],
  '/app/payouts': ['organizer'],

  '/app/admin/organizers': ['admin'],
  '/app/admin/users': ['admin'],
  '/app/admin/payouts': ['admin'],
  '/app/admin/finance': ['admin'],
  '/app/admin/settings': ['admin'],

  '/app/pos/sell': ['pos'],
  '/app/pos/sales': ['pos'],

  '/app/scan': ['scanner'],
  '/app/check-ins': ['scanner', 'organizer', 'admin'],
} as const satisfies Record<string, readonly Role[]>

export type ScreenPath = keyof typeof SCREEN_ROLES

/** Where each role lands after signing in: its dashboard. */
export const HOME = '/app'

/** True when `role` may open `path` (a pathname, optionally with ?query). */
export function canOpen(role: Role, path: string): boolean {
  const pathname = path.split(/[?#]/)[0] ?? ''
  // Pages outside the signed-in area (events list, event pages) are open to everyone.
  if (pathname !== '/app' && !pathname.startsWith('/app/')) return !['/login', '/register', '/register/organizer'].includes(pathname)
  for (const [pattern, roles] of Object.entries(SCREEN_ROLES)) {
    if (matchPath({ path: pattern, end: true }, pathname)) return (roles as readonly Role[]).includes(role)
  }
  return false // unknown /app/... page
}

/**
 * Where to go after signing in. Honour the page the visitor was sent away
 * from only when the account that signed in may open it; otherwise its
 * dashboard. Stops a page left behind by a previous user's session (e.g. an
 * admin screen) being opened for an attendee or scanner.
 */
export function landingPath(role: Role, from: unknown): string {
  return typeof from === 'string' && from.startsWith('/') && !from.startsWith('//') && canOpen(role, from) ? from : HOME
}

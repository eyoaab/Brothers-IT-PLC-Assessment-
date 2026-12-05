import { describe, expect, it } from 'vitest'
import type { Role } from '@/api'
import { canOpen, HOME, landingPath } from './access'
import { NAVIGATION } from './roles'

const ROLES: Role[] = ['attendee', 'organizer', 'admin', 'pos', 'scanner']

describe('Role access', () => {
  it.each(ROLES)('lets %s open every page in its own navigation', (role) => {
    for (const link of NAVIGATION[role]) expect(canOpen(role, link.to), link.to).toBe(true)
  })

  it('keeps each role out of the others’ screens', () => {
    expect(canOpen('attendee', '/app/admin/users')).toBe(false)
    expect(canOpen('scanner', '/app/sales')).toBe(false)
    expect(canOpen('pos', '/app/scan')).toBe(false)
    expect(canOpen('organizer', '/app/admin/payouts')).toBe(false)
    expect(canOpen('admin', '/app/events/7/edit')).toBe(false)
    expect(canOpen('organizer', '/app/events/7/edit')).toBe(true)
    expect(canOpen('pos', '/app/bookings/12')).toBe(true)
  })

  it.each(ROLES)('sends %s to its dashboard after sign-in by default', (role) => {
    expect(landingPath(role, undefined)).toBe(HOME)
  })

  it('returns to the requested page only when the signed-in role may open it', () => {
    expect(landingPath('admin', '/app/admin/users?page=2')).toBe('/app/admin/users?page=2')
    expect(landingPath('attendee', '/app/admin/users')).toBe(HOME)
    expect(landingPath('scanner', '/app/pos/sell')).toBe(HOME)
    expect(landingPath('attendee', '/events/24')).toBe('/events/24')
    expect(landingPath('pos', '/app/unknown')).toBe(HOME)
    expect(landingPath('attendee', '/login')).toBe(HOME)
    expect(landingPath('attendee', '//evil.example')).toBe(HOME)
  })
})

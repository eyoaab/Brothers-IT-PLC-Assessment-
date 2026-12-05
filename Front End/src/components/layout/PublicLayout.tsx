import { Link, Outlet } from 'react-router-dom'
import { NAVIGATION, ROLE_LABELS } from '@/auth/roles'
import { useAuth } from '@/auth/useAuth'
import { SidebarShell } from './AppLayout'
import type { SidebarSection } from './Sidebar'
import { TopBar, type TopLink } from './TopBar'

const LANDING_LINKS: TopLink[] = [
  { to: '/', label: 'Events', icon: 'calendar', end: true },
  { to: '/register/organizer', label: 'For organizers', icon: 'building' },
]

function Footer() {
  return (
    <footer className="border-t border-line bg-surface">
      <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 py-6 text-xs text-dim sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
        <p>© Brothers IT PLC. Ticket sales and event booking.</p>
        <nav aria-label="Footer" className="flex gap-5">
          <Link to="/" className="hover:text-ink">Events</Link>
          <Link to="/register/organizer" className="hover:text-ink">Organizers</Link>
          <Link to="/login" className="hover:text-ink">Sign in</Link>
        </nav>
      </div>
    </footer>
  )
}

/**
 * Events list and event pages. Visitors get the landing-page top bar; once
 * signed in, the same sidebar as the rest of the app (role screens + Explore).
 */
export function PublicLayout() {
  const { user } = useAuth()
  if (!user) return <AuthLayout />
  const roleLinks = NAVIGATION[user.role]
  const sections: SidebarSection[] = roleLinks.some((link) => link.to === '/')
    ? [{ label: ROLE_LABELS[user.role], links: roleLinks }] // already has "Browse events"
    : [{ label: ROLE_LABELS[user.role], links: roleLinks }, { label: 'Explore', links: [{ to: '/', label: 'Browse events', icon: 'calendar', end: true }] }]
  return (
    <SidebarShell sections={sections} footer={<Footer />}>
      <Outlet />
    </SidebarShell>
  )
}

/** Landing pages for visitors (events, sign-in, registration): top navigation bar only. */
export function AuthLayout() {
  return (
    <div className="flex min-h-screen flex-col">
      <TopBar links={LANDING_LINKS} label="Site" />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
      <Footer />
    </div>
  )
}

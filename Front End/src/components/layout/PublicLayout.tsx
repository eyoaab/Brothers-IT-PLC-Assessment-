import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { TopBar, type TopLink } from './TopBar'

export function PublicLayout() {
  const { user } = useAuth()
  const links: TopLink[] = [
    { to: '/', label: 'Events', icon: 'calendar', end: true },
    { to: '/register/organizer', label: 'For organizers', icon: 'building' },
    ...(user ? [{ to: '/app', label: 'Dashboard', icon: 'home' as const, end: true }] : []),
  ]
  return (
    <div className="flex min-h-screen flex-col">
      <TopBar links={links} label="Site" />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-8 sm:px-6 sm:py-10">
        <Outlet />
      </main>
      <footer className="border-t border-line bg-surface">
        <div className="mx-auto flex max-w-[1200px] flex-col gap-3 px-4 py-6 text-xs text-dim sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p>© Brothers IT PLC. Ticket sales and event booking.</p>
          <nav aria-label="Footer" className="flex gap-5">
            <Link to="/" className="hover:text-ink">Events</Link>
            <Link to="/register/organizer" className="hover:text-ink">Organizers</Link>
            <Link to="/login" className="hover:text-ink">Sign in</Link>
          </nav>
        </div>
      </footer>
    </div>
  )
}

import { Link, NavLink, Outlet } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { cn } from '@/lib/cn'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'

const linkClass = ({ isActive }: { isActive: boolean }) => cn('px-3 text-sm transition-colors hover:text-ink', isActive ? 'text-ink' : 'text-dim')

export function PublicLayout() {
  const { user } = useAuth()
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/80 backdrop-blur-md">
        <div className="mx-auto grid h-14 max-w-6xl grid-cols-[auto_1fr_auto] items-center gap-4 px-4 sm:px-6">
          <Logo />
          <nav aria-label="Site" className="hidden justify-center md:flex">
            <NavLink to="/" end className={linkClass}>Events</NavLink>
            <NavLink to="/register/organizer" className={linkClass}>For organizers</NavLink>
            {user && <NavLink to="/app" className={linkClass}>Dashboard</NavLink>}
          </nav>
          <div className="col-start-3">
            <UserMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-12 sm:px-6 sm:py-16">
        <Outlet />
      </main>
      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-8 text-xs text-dim sm:flex-row sm:items-center sm:justify-between sm:px-6">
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

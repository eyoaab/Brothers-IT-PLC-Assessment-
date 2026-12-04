import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'

export function PublicLayout() {
  const { user } = useAuth()
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <div className="flex items-center gap-8">
            <Logo />
            <nav className="hidden items-center gap-6 text-sm text-slate-600 md:flex">
              <Link to="/" className="hover:text-slate-900">Events</Link>
              <Link to="/register/organizer" className="hover:text-slate-900">For organizers</Link>
              {user && <Link to="/app" className="hover:text-slate-900">Dashboard</Link>}
            </nav>
          </div>
          <UserMenu />
        </div>
      </header>
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10 sm:px-6">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200">
        <p className="mx-auto max-w-6xl px-4 py-6 text-sm text-slate-500 sm:px-6">Brothers IT PLC · Ticket sales and event booking</p>
      </footer>
    </div>
  )
}

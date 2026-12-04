import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { buttonClass } from '../ui/buttonClass'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'

export function PublicLayout() {
  const { user } = useAuth()
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200/70 bg-white/80 backdrop-blur-md">
        <div className="mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-8">
            <Logo />
            <nav className="hidden items-center gap-6 text-sm font-medium text-slate-600 md:flex">
              <Link to="/" className="transition-colors hover:text-brand-600">Events</Link>
              <Link to="/register/organizer" className="transition-colors hover:text-brand-600">For organizers</Link>
            </nav>
          </div>
          <div className="flex items-center gap-2">
            {user && (
              <span className="hidden sm:block">
                <Link to="/app" className={buttonClass({ variant: 'secondary', size: 'sm' })}>
                  Dashboard
                </Link>
              </span>
            )}
            <UserMenu />
          </div>
        </div>
      </header>
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200/70 bg-white">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-3 px-4 py-6 text-sm text-slate-500 sm:flex-row sm:px-6 lg:px-8">
          <Logo />
          <p>© Brothers IT PLC · Ticket sales and event booking</p>
        </div>
      </footer>
    </div>
  )
}

import { Link, Outlet } from 'react-router-dom'
import { useAuth } from '@/auth/useAuth'
import { buttonClass } from '../ui/buttonClass'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'

export function PublicLayout() {
  const { user } = useAuth()
  return (
    <div className="flex min-h-screen flex-col">
      <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/90 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-4 sm:px-6">
          <Logo />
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
      <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6">
        <Outlet />
      </main>
      <footer className="border-t border-slate-200 py-6 text-center text-xs text-slate-500">
        Brothers IT PLC · Ticket sales and event booking
      </footer>
    </div>
  )
}

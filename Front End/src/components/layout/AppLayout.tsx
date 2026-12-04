import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { NAVIGATION, ROLE_LABELS } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useAuth'
import { cn } from '@/lib/cn'
import { Icon } from '../ui/Icon'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'

function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const user = useCurrentUser()
  return (
    <nav aria-label="Main" className="space-y-0.5">
      {NAVIGATION[user.role].map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          onClick={onNavigate}
          className={({ isActive }) =>
            cn(
              'flex items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors',
              isActive ? 'bg-slate-100 font-medium text-slate-900' : 'text-slate-600 hover:bg-slate-50 hover:text-slate-900',
            )
          }
        >
          {({ isActive }) => (
            <>
              <Icon name={item.icon} className={cn('size-4.5', isActive ? 'text-brand-600' : 'text-slate-400')} />
              {item.label}
            </>
          )}
        </NavLink>
      ))}
    </nav>
  )
}

/** Signed-in area: sidebar on large screens, slide-over menu on small ones. */
export function AppLayout() {
  const user = useCurrentUser()
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="hidden border-r border-slate-200 bg-white lg:block">
        <aside className="flex flex-col lg:sticky lg:top-0 lg:h-screen">
          <div className="flex h-16 items-center px-5">
            <Logo />
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-4">
            <p className="px-3 pb-2 text-xs text-slate-400">{ROLE_LABELS[user.role]}</p>
            <Navigation />
          </div>
        </aside>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-950/30" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-white shadow-xl">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo />
              <button type="button" onClick={() => setMenuOpen(false)} className="rounded-md p-1 text-slate-500" aria-label="Close menu">
                <Icon name="close" />
              </button>
            </div>
            <div className="px-3 py-2">
              <Navigation onNavigate={() => setMenuOpen(false)} />
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 lg:justify-end lg:px-10">
          <div className="flex items-center gap-2 lg:hidden">
            <button type="button" onClick={() => setMenuOpen(true)} className="rounded-md p-2 text-slate-600 hover:bg-slate-100" aria-label="Open menu">
              <Icon name="menu" />
            </button>
            <Logo />
          </div>
          <UserMenu />
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-8 sm:px-6 lg:px-10 lg:py-10">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

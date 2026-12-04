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
              'group flex items-center gap-3 rounded-lg px-3 py-2 text-sm font-medium transition-colors',
              isActive
                ? 'bg-white/10 text-white shadow-[inset_3px_0_0_var(--color-brand-400)]'
                : 'text-brand-200/80 hover:bg-white/5 hover:text-white',
            )
          }
        >
          <Icon name={item.icon} className="size-4.5 opacity-90" />
          {item.label}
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
      <div className="hidden bg-brand-950 lg:block">
      <aside className="relative flex overflow-hidden lg:sticky lg:top-0 lg:h-screen lg:flex-col">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -left-16 size-64 rounded-full bg-brand-600/30 blur-3xl" />
        <div className="relative flex h-16 items-center px-5">
          <Logo inverse />
        </div>
        <div className="relative flex-1 overflow-y-auto px-3 py-4">
          <p className="px-3 pb-2 text-[11px] font-semibold tracking-wider text-brand-300/70 uppercase">{ROLE_LABELS[user.role]}</p>
          <Navigation />
        </div>
        <p className="relative border-t border-white/10 px-6 py-4 text-[11px] text-brand-300/60">Brothers IT PLC · Ticketing</p>
      </aside>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-slate-950/50 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-brand-950 shadow-xl">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo inverse />
              <button type="button" onClick={() => setMenuOpen(false)} className="rounded-md p-1 text-brand-200 hover:text-white" aria-label="Close menu">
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
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-slate-200/80 bg-white/80 px-4 backdrop-blur-md sm:px-6">
          <div className="flex items-center gap-2 lg:hidden">
            <button type="button" onClick={() => setMenuOpen(true)} className="rounded-md p-2 text-slate-600 hover:bg-slate-100" aria-label="Open menu">
              <Icon name="menu" />
            </button>
            <Logo />
          </div>
          <p className="hidden text-sm text-slate-500 lg:block">
            <span className="font-medium text-slate-900">{ROLE_LABELS[user.role]}</span> workspace
          </p>
          <UserMenu />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

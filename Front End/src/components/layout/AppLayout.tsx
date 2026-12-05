import { useState } from 'react'
import { NavLink, Outlet } from 'react-router-dom'
import { NAVIGATION, ROLE_LABELS } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useAuth'
import { cn } from '@/lib/cn'
import { Icon } from '../ui/Icon'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'

/** Sidebar links on the navy panel: the active one in the highlight colour. */
function Navigation({ onNavigate }: { onNavigate?: () => void }) {
  const user = useCurrentUser()
  return (
    <nav aria-label="Main">
      <p className="px-3 pb-3 text-xs font-medium text-panel-dim">{ROLE_LABELS[user.role]}</p>
      <div className="space-y-1">
        {NAVIGATION[user.role].map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors',
                isActive ? 'bg-panel-raised text-highlight' : 'text-panel-fg/85 hover:bg-panel-raised/60 hover:text-panel-fg',
              )
            }
          >
            <Icon name={item.icon} className="size-[18px] shrink-0" />
            {item.label}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** Signed-in area: navy sidebar on large screens, slide-over menu on small ones. */
export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15.5rem_minmax(0,1fr)]">
      <div className="hidden bg-panel lg:block">
        <aside className="flex flex-col lg:sticky lg:top-0 lg:h-screen">
          <div className="flex h-20 items-center px-6">
            <Logo onPanel />
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-6">
            <Navigation />
          </div>
        </aside>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col bg-panel">
            <div className="flex h-16 items-center justify-between px-5">
              <Logo onPanel />
              <button
                type="button"
                onClick={() => setMenuOpen(false)}
                className="rounded-lg p-1.5 text-panel-dim hover:bg-panel-raised hover:text-panel-fg"
                aria-label="Close menu"
              >
                <Icon name="close" className="size-4.5" />
              </button>
            </div>
            <div className="overflow-y-auto px-3 py-4">
              <Navigation onNavigate={() => setMenuOpen(false)} />
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-line bg-canvas/85 px-4 backdrop-blur-md sm:px-6 lg:justify-end lg:px-8">
          <div className="flex items-center gap-1.5 lg:hidden">
            <button type="button" onClick={() => setMenuOpen(true)} className="rounded-lg p-2 text-dim hover:bg-muted hover:text-ink" aria-label="Open menu">
              <Icon name="menu" className="size-4.5" />
            </button>
            <Logo />
          </div>
          <UserMenu />
        </header>
        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
          <Outlet />
        </main>
      </div>
    </div>
  )
}

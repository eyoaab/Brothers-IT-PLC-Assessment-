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
    <nav aria-label="Main">
      <p className="eyebrow px-3 pb-2">{ROLE_LABELS[user.role]}</p>
      <div className="space-y-px">
        {NAVIGATION[user.role].map((item) => (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            onClick={onNavigate}
            className={({ isActive }) =>
              cn(
                'flex items-center gap-2.5 rounded px-3 py-[7px] text-sm transition-colors',
                isActive ? 'bg-muted font-medium text-ink' : 'text-dim hover:bg-muted/60 hover:text-ink',
              )
            }
          >
            {({ isActive }) => (
              <>
                <Icon name={item.icon} className={cn('size-4', isActive && 'text-accent')} />
                {item.label}
              </>
            )}
          </NavLink>
        ))}
      </div>
    </nav>
  )
}

/** Signed-in area: sidebar on large screens, slide-over menu on small ones. */
export function AppLayout() {
  const [menuOpen, setMenuOpen] = useState(false)
  return (
    <div className="min-h-screen lg:grid lg:grid-cols-[15rem_minmax(0,1fr)]">
      <div className="hidden border-r border-line lg:block">
        <aside className="flex flex-col lg:sticky lg:top-0 lg:h-screen">
          <div className="flex h-14 items-center border-b border-line px-5">
            <Logo />
          </div>
          <div className="flex-1 overflow-y-auto px-2.5 py-5">
            <Navigation />
          </div>
        </aside>
      </div>

      {menuOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" className="absolute inset-0 bg-black/40" onClick={() => setMenuOpen(false)} />
          <div className="absolute inset-y-0 left-0 flex w-72 max-w-[85%] flex-col border-r border-line bg-canvas">
            <div className="flex h-14 items-center justify-between border-b border-line px-5">
              <Logo />
              <button type="button" onClick={() => setMenuOpen(false)} className="rounded p-1 text-dim hover:text-ink" aria-label="Close menu">
                <Icon name="close" className="size-4.5" />
              </button>
            </div>
            <div className="px-2.5 py-5">
              <Navigation onNavigate={() => setMenuOpen(false)} />
            </div>
          </div>
        </div>
      )}

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-line bg-canvas/80 px-4 backdrop-blur-md sm:px-6 lg:justify-end lg:px-10">
          <div className="flex items-center gap-1.5 lg:hidden">
            <button type="button" onClick={() => setMenuOpen(true)} className="rounded p-2 text-dim hover:bg-muted hover:text-ink" aria-label="Open menu">
              <Icon name="menu" className="size-4.5" />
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

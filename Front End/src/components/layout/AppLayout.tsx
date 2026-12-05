import { useEffect, useState, type ReactNode } from 'react'
import { Outlet, useLocation } from 'react-router-dom'
import { NAVIGATION, ROLE_LABELS } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useAuth'
import { cn } from '@/lib/cn'
import { Icon } from '../ui/Icon'
import { Logo } from './Logo'
import { Sidebar, type SidebarSection } from './Sidebar'
import { UserMenu } from './UserMenu'

const COLLAPSED_KEY = 'tickets.sidebar.collapsed'

function readCollapsed() {
  try {
    return localStorage.getItem(COLLAPSED_KEY) === '1'
  } catch {
    return false
  }
}

/** Signed-in area: the role's screens in the sidebar. */
export function AppLayout() {
  const user = useCurrentUser()
  return (
    <SidebarShell sections={[{ label: ROLE_LABELS[user.role], links: NAVIGATION[user.role] }]}>
      <Outlet />
    </SidebarShell>
  )
}

/**
 * Page frame with a sidebar. Large screens: the sidebar collapses to an icon
 * rail (the choice is remembered). Smaller screens: the same list in a slide-in
 * drawer. The top bar holds the account menu.
 */
export function SidebarShell({ sections, children, footer }: { sections: SidebarSection[]; children: ReactNode; footer?: ReactNode }) {
  const [collapsed, setCollapsed] = useState(readCollapsed)
  const { pathname } = useLocation()
  // The drawer remembers the page it was opened on, so it closes by itself after navigating.
  const [drawerOn, setDrawerOn] = useState<string | null>(null)
  const drawerOpen = drawerOn === pathname
  const closeDrawer = () => setDrawerOn(null)

  const toggleCollapsed = () =>
    setCollapsed((value) => {
      try {
        localStorage.setItem(COLLAPSED_KEY, value ? '0' : '1')
      } catch {
        // Storage unavailable: the choice lasts for this visit only.
      }
      return !value
    })

  // Escape closes the drawer; the page behind does not scroll while it is open.
  useEffect(() => {
    if (!drawerOpen) return
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setDrawerOn(null)
    document.addEventListener('keydown', onKey)
    const overflow = document.body.style.overflow
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
    }
  }, [drawerOpen])

  return (
    <div className="min-h-screen">
      {/* Desktop sidebar */}
      <aside
        className={cn(
          'fixed inset-y-0 left-0 z-30 hidden border-r border-line bg-surface transition-[width] duration-200 lg:block',
          collapsed ? 'w-[68px]' : 'w-60',
        )}
      >
        <Sidebar sections={sections} collapsed={collapsed} onToggleCollapsed={toggleCollapsed} />
      </aside>

      {/* Mobile / tablet drawer */}
      {drawerOpen && (
        <div className="fixed inset-0 z-40 lg:hidden">
          <button type="button" aria-label="Close menu" tabIndex={-1} className="backdrop-in absolute inset-0 bg-black/50" onClick={closeDrawer} />
          <aside className="drawer-in absolute inset-y-0 left-0 w-72 max-w-[85%] border-r border-line bg-surface shadow-popover">
            <Sidebar sections={sections} onNavigate={closeDrawer} onClose={closeDrawer} />
          </aside>
        </div>
      )}

      <div className={cn('flex min-h-screen flex-col transition-[padding] duration-200', collapsed ? 'lg:pl-[68px]' : 'lg:pl-60')}>
        <header className="sticky top-0 z-20 flex h-[52px] items-center gap-2 border-b border-line bg-surface/90 px-4 backdrop-blur-md sm:px-6">
          <button
            type="button"
            onClick={() => setDrawerOn(pathname)}
            className="-ml-1.5 flex size-8 items-center justify-center rounded-md text-dim hover:bg-muted hover:text-ink lg:hidden"
            aria-label="Open menu"
            aria-expanded={drawerOpen}
          >
            <Icon name="menu" className="size-4.5" />
          </button>
          <div className="lg:hidden">
            <Logo />
          </div>
          <div className="ml-auto">
            <UserMenu />
          </div>
        </header>
        <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8">{children}</main>
        {footer}
      </div>
    </div>
  )
}

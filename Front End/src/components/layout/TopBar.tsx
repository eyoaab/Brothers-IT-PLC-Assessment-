import { useState } from 'react'
import { NavLink, useLocation } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Icon, type IconGlyph } from '../ui/Icon'
import { Logo } from './Logo'
import { UserMenu } from './UserMenu'

export interface TopLink {
  to: string
  label: string
  icon?: IconGlyph
  end?: boolean
}

/**
 * Slim top navigation used on every page: logo, text links, then the account
 * menu. On small screens the links fold into a drop-down sheet.
 */
export function TopBar({ links, label = 'Main' }: { links: TopLink[]; label?: string }) {
  const { pathname } = useLocation()
  // The sheet remembers the page it was opened on, so it closes by itself after navigating.
  const [openOn, setOpenOn] = useState<string | null>(null)
  const open = openOn === pathname

  return (
    <header className="sticky top-0 z-30 border-b border-line bg-surface">
      <div className="mx-auto flex h-[52px] max-w-[1200px] items-center gap-2 px-4 sm:px-6">
        <button
          type="button"
          onClick={() => setOpenOn(open ? null : pathname)}
          className="-ml-1.5 flex size-8 items-center justify-center rounded-md text-dim hover:bg-muted hover:text-ink md:hidden"
          aria-label={open ? 'Close menu' : 'Open menu'}
          aria-expanded={open}
        >
          <Icon name={open ? 'close' : 'menu'} className="size-4.5" />
        </button>
        <Logo />
        <nav aria-label={label} className="ml-4 hidden h-full items-stretch gap-1 md:flex">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn(
                  // Active link: full-strength text with an orange underline at the bar's edge.
                  'relative flex items-center px-2.5 text-sm transition-colors',
                  isActive
                    ? 'font-medium text-ink after:absolute after:inset-x-2.5 after:-bottom-px after:h-0.5 after:rounded-full after:bg-accent'
                    : 'text-dim hover:text-ink',
                )
              }
            >
              {link.label}
            </NavLink>
          ))}
        </nav>
        <div className="ml-auto">
          <UserMenu />
        </div>
      </div>

      {open && (
        <nav aria-label={label} className="popover-in border-t border-line bg-surface px-3 py-2 md:hidden">
          {links.map((link) => (
            <NavLink
              key={link.to}
              to={link.to}
              end={link.end}
              className={({ isActive }) =>
                cn('flex items-center gap-3 rounded-md px-3 py-2.5 text-sm', isActive ? 'bg-muted font-medium text-ink' : 'text-dim hover:bg-muted hover:text-ink')
              }
            >
              {link.icon && <Icon name={link.icon} className="size-4" />}
              {link.label}
            </NavLink>
          ))}
        </nav>
      )}
    </header>
  )
}

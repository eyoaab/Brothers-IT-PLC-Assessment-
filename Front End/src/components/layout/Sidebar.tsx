import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Icon, type IconGlyph } from '../ui/Icon'
import { BrandMark } from './BrandMark'
import { Logo } from './Logo'

export interface SidebarLink {
  to: string
  label: string
  icon: IconGlyph
  end?: boolean
}

/** A titled group of links, e.g. the role's screens or "Explore". */
export interface SidebarSection {
  label: string
  links: SidebarLink[]
}

interface Props {
  sections: SidebarSection[]
  /** Icon-only rail (desktop). Labels stay in the DOM for screen readers. */
  collapsed?: boolean
  onToggleCollapsed?: () => void
  /** Called after a link is chosen, e.g. to close the mobile drawer. */
  onNavigate?: () => void
  onClose?: () => void
}

/** The role's screens as a vertical list: brand on top, collapse control at the bottom. */
export function Sidebar({ sections, collapsed = false, onToggleCollapsed, onNavigate, onClose }: Props) {
  return (
    <div className="flex h-full flex-col">
      <div className={cn('flex h-[52px] shrink-0 items-center border-b border-line', collapsed ? 'justify-center' : 'justify-between px-4')}>
        {collapsed ? <BrandMark /> : <Logo alwaysShowName />}
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="flex size-8 items-center justify-center rounded-md text-dim hover:bg-muted hover:text-ink"
            aria-label="Close menu"
          >
            <Icon name="close" className="size-4.5" />
          </button>
        )}
      </div>

      {/* The rail does not scroll, so its hover labels can extend past its edge. */}
      <nav aria-label="Main" className={cn('flex-1 px-2.5 py-4', collapsed ? 'overflow-visible' : 'overflow-y-auto')}>
        {sections.map((section, index) => (
          <div key={section.label} className={cn(index > 0 && (collapsed ? 'mt-3 border-t border-line pt-3' : 'mt-5'))}>
            <p className={cn('px-3 pb-2 text-xs font-medium text-dim', collapsed && 'sr-only')}>{section.label}</p>
            <ul className="space-y-0.5">
              {section.links.map((item) => (
                <li key={item.to} className="group/item relative">
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onNavigate}
                    className={({ isActive }) =>
                      cn(
                        'relative flex h-10 items-center gap-3 rounded-md text-sm transition-colors',
                        collapsed ? 'justify-center' : 'px-3',
                        isActive
                          ? // Active: filled row, orange icon and a short orange bar on the left edge.
                            'bg-muted font-medium text-ink before:absolute before:top-2 before:bottom-2 before:-left-2.5 before:w-[3px] before:rounded-r-full before:bg-accent [&>svg]:text-accent'
                          : 'text-dim hover:bg-muted/70 hover:text-ink',
                      )
                    }
                  >
                    <Icon name={item.icon} className="size-[18px] shrink-0" />
                    <span className={cn('truncate', collapsed && 'sr-only')}>{item.label}</span>
                  </NavLink>
                  {collapsed && (
                    // Hover / focus label for the icon rail.
                    <span
                      aria-hidden="true"
                      className="pointer-events-none absolute top-1/2 left-full z-50 ml-3 -translate-y-1/2 rounded-md bg-ink px-2.5 py-1.5 text-xs font-medium whitespace-nowrap text-canvas opacity-0 shadow-popover transition-opacity group-hover/item:opacity-100 group-focus-within/item:opacity-100"
                    >
                      {item.label}
                    </span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        ))}
      </nav>

      {onToggleCollapsed && (
        <div className="border-t border-line p-2.5">
          <button
            type="button"
            onClick={onToggleCollapsed}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            title={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className={cn(
              'flex h-9 w-full items-center gap-3 rounded-md text-sm text-dim transition-colors hover:bg-muted hover:text-ink',
              collapsed ? 'justify-center' : 'px-3',
            )}
          >
            <Icon name={collapsed ? 'chevron-right' : 'chevron-left'} className="size-4" />
            {!collapsed && 'Collapse'}
          </button>
        </div>
      )}
    </div>
  )
}

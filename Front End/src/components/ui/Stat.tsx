import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Icon, IconChip, type IconGlyph } from './Icon'

interface StatProps {
  label: string
  value: ReactNode
  hint?: ReactNode
  /** Shows the value in the highlight colour: the page's key number. */
  emphasis?: boolean
  icon?: IconGlyph
  /** Round shortcut button in the corner, e.g. "New event". */
  action?: { to: string; label: string; icon?: IconGlyph }
  /** `panel` (navy, default) for headline figures, `surface` (white) for supporting ones. */
  tone?: 'panel' | 'surface'
}

/** One figure on a tile: navy for headline figures, white for supporting ones. */
export function Stat({ label, value, hint, emphasis, icon, action, tone = 'panel' }: StatProps) {
  const panel = tone === 'panel'
  return (
    <div
      className={cn(
        'relative flex min-h-30 flex-col rounded-lg p-4 sm:p-5',
        panel ? 'border border-line bg-panel text-panel-fg shadow-card' : 'border border-line bg-surface text-ink',
      )}
    >
      <p className="flex items-center gap-2.5 text-sm font-medium">
        {icon && <IconChip name={icon} size="sm" tone={panel ? 'panel' : 'accent'} />}
        <span className="truncate">{label}</span>
      </p>
      <p
        className={cn(
          'mt-auto pt-4 text-2xl font-bold tracking-tight tabular-nums',
          emphasis ? (panel ? 'text-highlight' : 'text-accent') : panel ? 'text-panel-fg' : 'text-ink',
        )}
      >
        {value}
      </p>
      {hint && (
        <p
          className={cn(
            'mt-0.5 text-xs',
            panel ? 'text-panel-dim [&_.link]:text-panel-fg [&_.link]:decoration-panel-dim' : 'text-dim',
            action && 'pr-10',
          )}
        >
          {hint}
        </p>
      )}
      {action && (
        <Link
          to={action.to}
          aria-label={action.label}
          title={action.label}
          className="absolute right-4 bottom-4 flex size-8 items-center justify-center rounded-full bg-highlight text-highlight-fg transition hover:scale-105 focus-visible:outline-highlight"
        >
          <Icon name={action.icon ?? 'plus'} className="size-4" />
        </Link>
      )}
    </div>
  )
}

const COLUMNS = { 2: 'lg:grid-cols-2', 3: 'lg:grid-cols-3', 4: 'lg:grid-cols-4' } as const

/** Stat tiles: one column on phones, two on tablets, `columns` per row on desktops. */
export function StatGrid({ children, columns = 4, className }: { children: ReactNode; columns?: keyof typeof COLUMNS; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-1 gap-3 sm:grid-cols-2 lg:gap-4',
        COLUMNS[columns],
        // A lone last tile on a two-column tablet row takes the full width.
        'max-lg:sm:[&>*:last-child:nth-child(odd)]:col-span-2',
        className,
      )}
    >
      {children}
    </div>
  )
}

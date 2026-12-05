import type { ComponentProps, ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Icon, IconChip, type IconGlyph } from './Icon'

/** Navy container for headline figures and charts. */
export function Panel({ className, ...rest }: ComponentProps<'section'>) {
  return <section className={cn('rounded-lg border border-line bg-panel p-5 text-panel-fg shadow-card', className)} {...rest} />
}

export function PanelHeader({
  icon,
  title,
  subtitle,
  actions,
}: {
  icon?: IconGlyph
  title: ReactNode
  subtitle?: ReactNode
  actions?: ReactNode
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2.5 text-[15px] font-semibold">
          {icon && <IconChip name={icon} size="sm" tone="panel" />}
          {title}
        </h2>
        {subtitle && <p className="mt-0.5 text-sm text-panel-dim">{subtitle}</p>}
      </div>
      {actions}
    </div>
  )
}

/** Coloured dot + label above a figure, as in a chart legend. */
export function LegendValue({ color, label, value }: { color: string; label: string; value: ReactNode }) {
  return (
    <div>
      <p className="flex items-center gap-1.5 text-xs text-panel-dim">
        <span className="size-2 rounded-full" style={{ backgroundColor: color }} aria-hidden="true" />
        {label}
      </p>
      <p className="mt-0.5 text-lg font-bold tracking-tight tabular-nums sm:text-xl">{value}</p>
    </div>
  )
}

/** "See all ›" link used in panel and card headers. */
export function SeeAll({ to, label = 'See all', onPanel = false }: { to: string; label?: string; onPanel?: boolean }) {
  return (
    <Link
      to={to}
      className={cn(
        'inline-flex items-center gap-1 text-sm font-medium transition-colors',
        onPanel ? 'text-panel-fg/90 hover:text-highlight' : 'text-ink hover:text-accent',
      )}
    >
      {label}
      <Icon name="chevron-right" className="size-4" />
    </Link>
  )
}

/** Light cyan call-out with an optional action link, e.g. "3 payouts waiting · Review now". */
export function Banner({ title, message, action }: { title: ReactNode; message?: ReactNode; action?: { to: string; label: string } }) {
  return (
    <div className="rounded-lg border border-highlight/60 bg-accent-soft px-5 py-4">
      <p className="font-semibold text-ink">{title}</p>
      {message && <p className="mt-1 text-sm text-dim">{message}</p>}
      {action && (
        <div className="mt-2.5">
          <SeeAll to={action.to} label={action.label} />
        </div>
      )}
    </div>
  )
}

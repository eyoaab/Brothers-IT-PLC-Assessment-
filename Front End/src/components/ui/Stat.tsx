import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** One figure inside a StatGrid. `emphasis` tints the value for the page's key number. */
export function Stat({ label, value, hint, emphasis }: { label: string; value: ReactNode; hint?: ReactNode; emphasis?: boolean }) {
  return (
    <div className="bg-surface px-4 py-3.5 sm:px-5 sm:py-4">
      <p className="eyebrow">{label}</p>
      <p className={cn('mt-1.5 text-xl font-semibold tracking-tight tabular-nums', emphasis ? 'text-accent' : 'text-ink')}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-dim">{hint}</p>}
    </div>
  )
}

/** A single bordered strip of figures divided by hairlines (not a card per number). */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-md border border-line bg-line lg:auto-cols-fr lg:grid-flow-col',
        '[&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1',
        className,
      )}
    >
      {children}
    </div>
  )
}

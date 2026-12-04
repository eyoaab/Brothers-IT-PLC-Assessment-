import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

/** One figure inside a StatGrid. `emphasis` colours the value for the page's key number. */
export function Stat({ label, value, hint, emphasis }: { label: string; value: ReactNode; hint?: ReactNode; emphasis?: boolean }) {
  return (
    <div className="bg-white px-5 py-4">
      <p className="text-sm text-slate-500">{label}</p>
      <p className={cn('mt-1 text-xl font-semibold sm:text-2xl tracking-tight tabular-nums', emphasis ? 'text-brand-700' : 'text-slate-900')}>{value}</p>
      {hint && <p className="mt-0.5 text-xs text-slate-500 [&_a]:text-brand-600 [&_a]:hover:text-brand-700">{hint}</p>}
    </div>
  )
}

/** A single bordered panel of figures separated by hairlines (not a card per number). */
export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={cn(
        'grid grid-cols-2 gap-px overflow-hidden rounded-lg border border-slate-200 bg-slate-200 lg:auto-cols-fr lg:grid-flow-col',
        '[&>*:last-child:nth-child(odd)]:col-span-2 lg:[&>*:last-child:nth-child(odd)]:col-span-1',
        className,
      )}
    >
      {children}
    </div>
  )
}

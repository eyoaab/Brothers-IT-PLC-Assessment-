import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Icon, type IconGlyph } from './Icon'

/** Key figure tile. `emphasis` highlights the single most important number on a page. */
export function Stat({ label, value, hint, emphasis, icon }: { label: string; value: ReactNode; hint?: ReactNode; emphasis?: boolean; icon?: IconGlyph }) {
  return (
    <div
      className={cn(
        'relative overflow-hidden rounded-2xl p-4 sm:p-5',
        emphasis
          ? 'bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 text-white shadow-lift'
          : 'border border-slate-200/80 bg-white shadow-card',
      )}
    >
      {emphasis && <div aria-hidden="true" className="bg-dots absolute inset-0 opacity-60 [mask-image:linear-gradient(to_bottom_left,black,transparent_70%)]" />}
      <div className="relative">
        <div className="flex items-start justify-between gap-2">
          <p className={cn('text-xs font-medium', emphasis ? 'text-brand-100' : 'text-slate-500')}>{label}</p>
          {icon && (
            <span
              className={cn(
                '-mt-1 -mr-1 flex size-8 shrink-0 items-center justify-center rounded-lg',
                emphasis ? 'bg-white/15 text-white ring-1 ring-white/20' : 'bg-brand-50 text-brand-600',
              )}
            >
              <Icon name={icon} className="size-4" />
            </span>
          )}
        </div>
        <p className="mt-2 text-xl font-bold tracking-tight tabular-nums sm:text-2xl">{value}</p>
        {hint && <p className={cn('mt-1 text-xs', emphasis ? 'text-brand-200 [&_a]:text-white' : 'text-slate-500')}>{hint}</p>}
      </div>
    </div>
  )
}

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-2 gap-3 sm:gap-4 lg:grid-cols-4', className)}>{children}</div>
}

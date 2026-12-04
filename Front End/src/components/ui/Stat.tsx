import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export function Stat({ label, value, hint, emphasis }: { label: string; value: ReactNode; hint?: ReactNode; emphasis?: boolean }) {
  return (
    <div className={cn('rounded-xl border p-4', emphasis ? 'border-slate-900 bg-slate-900 text-white' : 'border-slate-200 bg-white')}>
      <p className={cn('text-xs font-medium', emphasis ? 'text-slate-300' : 'text-slate-500')}>{label}</p>
      <p className="mt-1.5 text-xl font-semibold tracking-tight tabular-nums sm:text-2xl">{value}</p>
      {hint && <p className={cn('mt-1 text-xs', emphasis ? 'text-slate-400' : 'text-slate-500')}>{hint}</p>}
    </div>
  )
}

export function StatGrid({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn('grid grid-cols-2 gap-3 lg:grid-cols-4', className)}>{children}</div>
}

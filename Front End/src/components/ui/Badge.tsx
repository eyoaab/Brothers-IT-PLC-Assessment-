import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { titleCase } from '@/lib/format'

export type Tone = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet'

const TONES: Record<Tone, string> = {
  neutral: 'bg-slate-100 text-slate-700 ring-slate-200',
  green: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
  amber: 'bg-amber-50 text-amber-800 ring-amber-200',
  red: 'bg-red-50 text-red-700 ring-red-200',
  blue: 'bg-sky-50 text-sky-700 ring-sky-200',
  violet: 'bg-violet-50 text-violet-700 ring-violet-200',
}

export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span
      className={cn(
        'inline-flex items-center rounded-full px-2 py-0.5 text-xs font-medium whitespace-nowrap ring-1 ring-inset',
        TONES[tone],
        className,
      )}
    >
      {children}
    </span>
  )
}

/** Every status value the API returns, mapped to a colour. */
const STATUS_TONES: Record<string, Tone> = {
  // events
  draft: 'neutral',
  published: 'green',
  // bookings / payments / payouts / organizers
  pending: 'amber',
  confirmed: 'green',
  succeeded: 'green',
  approved: 'green',
  failed: 'red',
  rejected: 'red',
  cancelled: 'red',
  expired: 'neutral',
  refunded: 'violet',
  // tickets
  valid: 'green',
  used: 'blue',
  // channels
  online: 'blue',
  pos: 'violet',
  cash: 'violet',
}

const LABELS: Record<string, string> = { pos: 'Point of sale' }

export function StatusBadge({ status }: { status: string }) {
  return <Badge tone={STATUS_TONES[status] ?? 'neutral'}>{LABELS[status] ?? titleCase(status)}</Badge>
}

import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { titleCase } from '@/lib/format'

export type Tone = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet'

const DOTS: Record<Tone, string> = {
  neutral: 'bg-dim',
  green: 'bg-success',
  amber: 'bg-warning',
  red: 'bg-danger',
  blue: 'bg-info',
  violet: 'bg-accent',
}

/** Status shown as a coloured dot beside plain text (no filled pills). */
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return (
    <span className={cn('inline-flex items-center gap-1.5 text-xs font-medium whitespace-nowrap text-ink', className)}>
      <span aria-hidden="true" className={cn('size-1.5 shrink-0 rounded-full', DOTS[tone])} />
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

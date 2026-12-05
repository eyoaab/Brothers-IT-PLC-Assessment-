import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { titleCase } from '@/lib/format'

export type Tone = 'neutral' | 'green' | 'amber' | 'red' | 'blue' | 'violet'

const TEXT: Record<Tone, string> = {
  neutral: 'text-dim',
  green: 'text-success',
  amber: 'text-warning',
  red: 'text-danger',
  blue: 'text-info',
  violet: 'text-accent',
}

/** Status as coloured text, like a difficulty label: no pill, no dot. */
export function Badge({ tone = 'neutral', children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn('inline-flex items-center text-xs font-medium whitespace-nowrap', TEXT[tone], className)}>{children}</span>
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

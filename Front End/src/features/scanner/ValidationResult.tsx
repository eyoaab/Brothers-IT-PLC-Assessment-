import type { TicketValidationResult } from '@/api'
import { ApiError, errorMessage } from '@/api/errors'
import { Icon } from '@/components/ui/Icon'
import { cn } from '@/lib/cn'
import { formatDateTime } from '@/lib/format'

export type ScanOutcome =
  | { kind: 'valid'; code: string; result: TicketValidationResult }
  | { kind: 'invalid'; code: string; error: unknown }

const TITLES: Record<string, string> = {
  ticket_not_found: 'Ticket not found',
  ticket_already_used: 'Already checked in',
  ticket_cancelled: 'Ticket cancelled',
  event_cancelled: 'Event cancelled',
  booking_not_confirmed: 'Booking not paid',
  event_not_assigned: 'Wrong event',
}

/** Large, glanceable result for the door: green to admit, red to refuse. */
export function ValidationResult({ outcome }: { outcome: ScanOutcome }) {
  if (outcome.kind === 'valid') {
    const { ticket } = outcome.result
    return (
      <div role="status" className="rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-900">
        <div className="flex items-center gap-3">
          <Icon name="check-circle" className="size-8 text-emerald-600" />
          <div>
            <p className="text-lg font-semibold">Valid — admit</p>
            <p className="text-sm">{outcome.result.message}</p>
          </div>
        </div>
        <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
          <Item label="Holder" value={ticket.holder_name || '—'} />
          <Item label="Ticket type" value={ticket.ticket_type} />
          <Item label="Ticket" value={ticket.ticket_number} mono />
          <Item label="Event" value={ticket.event.title} />
        </dl>
      </div>
    )
  }

  const error = outcome.error
  const code = error instanceof ApiError ? error.code : 'error'
  const details = error instanceof ApiError ? error.details : {}
  const checkedInAt = typeof details.checked_in_at === 'string' ? details.checked_in_at : null
  const scanner = typeof details.scanner === 'string' ? details.scanner : null
  return (
    <div role="alert" className={cn('rounded-xl border p-5', 'border-red-200 bg-red-50 text-red-900')}>
      <div className="flex items-center gap-3">
        <Icon name="x-circle" className="size-8 text-red-600" />
        <div>
          <p className="text-lg font-semibold">{TITLES[code] ?? 'Not valid'} — do not admit</p>
          <p className="text-sm">{errorMessage(error)}</p>
        </div>
      </div>
      {checkedInAt && (
        <p className="mt-3 text-sm">
          First checked in {formatDateTime(checkedInAt)}
          {scanner ? ` by ${scanner}` : ''}.
        </p>
      )}
      <p className="mt-3 font-mono text-xs break-all opacity-70">{outcome.code}</p>
    </div>
  )
}

function Item({ label, value, mono }: { label: string; value: string; mono?: boolean }) {
  return (
    <div>
      <dt className="text-emerald-700">{label}</dt>
      <dd className={cn('font-medium', mono && 'font-mono')}>{value}</dd>
    </div>
  )
}

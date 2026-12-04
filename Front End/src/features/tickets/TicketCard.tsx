import { Link } from 'react-router-dom'
import type { Ticket } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { formatDateTime } from '@/lib/format'

/** One ticket as a list row; place inside a `divide-y` container. */
export function TicketCard({ ticket }: { ticket: Ticket }) {
  return (
    <Link to={`/app/tickets/${ticket.id}`} className="flex items-center justify-between gap-4 px-5 py-4 transition-colors hover:bg-slate-50">
      <div className="min-w-0">
        <p className="truncate font-medium text-slate-900">{ticket.event.title}</p>
        <p className="mt-0.5 truncate text-sm text-slate-500">
          {formatDateTime(ticket.event.start_at)} · {ticket.ticket_type} · <span className="font-mono text-xs">{ticket.ticket_number}</span>
        </p>
      </div>
      <StatusBadge status={ticket.status} />
    </Link>
  )
}

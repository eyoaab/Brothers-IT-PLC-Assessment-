import { Link } from 'react-router-dom'
import type { Ticket } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { Icon } from '@/components/ui/Icon'
import { formatDateTime } from '@/lib/format'

export function TicketCard({ ticket }: { ticket: Ticket }) {
  return (
    <Link
      to={`/app/tickets/${ticket.id}`}
      className="group flex items-stretch overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:shadow-md"
    >
      <div className="flex w-14 shrink-0 items-center justify-center border-r border-dashed border-slate-200 bg-slate-50 text-slate-400 group-hover:text-slate-700">
        <Icon name="ticket" />
      </div>
      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate font-medium text-slate-900">{ticket.event.title}</p>
          <StatusBadge status={ticket.status} />
        </div>
        <p className="mt-1 text-sm text-slate-500">{formatDateTime(ticket.event.start_at)}</p>
        <p className="mt-2 text-xs text-slate-500">
          {ticket.ticket_type} · <span className="font-mono">{ticket.ticket_number}</span>
        </p>
      </div>
    </Link>
  )
}

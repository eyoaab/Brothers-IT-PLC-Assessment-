import { Link } from 'react-router-dom'
import type { Ticket } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { Icon } from '@/components/ui/Icon'
import { formatDateTime } from '@/lib/format'

export function TicketCard({ ticket }: { ticket: Ticket }) {
  return (
    <Link
      to={`/app/tickets/${ticket.id}`}
      className="group flex items-stretch overflow-hidden rounded-xl border border-zinc-200 bg-white transition hover:shadow-md"
    >
      <div className="flex w-14 shrink-0 items-center justify-center border-r border-dashed border-zinc-200 bg-zinc-50 text-zinc-400 group-hover:text-zinc-700">
        <Icon name="ticket" />
      </div>
      <div className="min-w-0 flex-1 p-4">
        <div className="flex items-start justify-between gap-2">
          <p className="truncate font-medium text-zinc-900">{ticket.event.title}</p>
          <StatusBadge status={ticket.status} />
        </div>
        <p className="mt-1 text-sm text-zinc-500">{formatDateTime(ticket.event.start_at)}</p>
        <p className="mt-2 text-xs text-zinc-500">
          {ticket.ticket_type} · <span className="font-mono">{ticket.ticket_number}</span>
        </p>
      </div>
    </Link>
  )
}

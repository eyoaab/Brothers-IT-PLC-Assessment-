import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { queryKeys, ticketsApi, type TicketDetail } from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { StatusBadge } from '@/components/ui/Badge'
import { DownloadButton } from '@/components/ui/DownloadButton'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryView } from '@/components/ui/QueryView'
import { cn } from '@/lib/cn'
import { formatDateTime, formatTime } from '@/lib/format'

export function TicketDetailPage() {
  const id = Number(useParams().id)
  const user = useCurrentUser()
  const query = useQuery({ queryKey: queryKeys.tickets.detail(id), queryFn: () => ticketsApi.get(id) })
  return (
    <QueryView query={query} loadingLabel="Loading ticket…">
      {(ticket) => (
        <div>
          <PageHeader
            back={user.role === 'attendee' ? { to: '/app/tickets', label: 'My tickets' } : { to: '/app', label: 'Dashboard' }}
            title="E-ticket"
            actions={<DownloadButton label="Download PDF" onDownload={() => ticketsApi.download(ticket.id, ticket.ticket_number)} />}
          />
          <ETicket ticket={ticket} />
        </div>
      )}
    </QueryView>
  )
}

/** Printable ticket: every field the brief requires plus the QR code. */
export function ETicket({ ticket }: { ticket: TicketDetail }) {
  const inactive = ticket.status !== 'valid'
  return (
    <article className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-line bg-surface md:grid md:grid-cols-[minmax(0,1fr)_16rem]">
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <div>
            <p className="text-sm text-dim">{ticket.ticket_type} admission</p>
            <h2 className="mt-1 text-xl font-semibold tracking-tight text-ink">{ticket.event.title}</h2>
          </div>
          <StatusBadge status={ticket.status} />
        </div>
        <dl className="mt-8 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <div className="col-span-2">
            <dt className="text-dim">Venue</dt>
            <dd className="font-medium text-ink">{ticket.event.venue}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-dim">Date and time</dt>
            <dd className="font-medium text-ink">
              {formatDateTime(ticket.event.start_at)} – {formatTime(ticket.event.end_at)}
            </dd>
          </div>
          <div>
            <dt className="text-dim">Ticket type</dt>
            <dd className="font-medium text-ink">{ticket.ticket_type}</dd>
          </div>
          <div>
            <dt className="text-dim">Holder</dt>
            <dd className="font-medium text-ink">{ticket.holder_name || '—'}</dd>
          </div>
          <div>
            <dt className="text-dim">Ticket number</dt>
            <dd className="font-mono font-medium text-ink">{ticket.ticket_number}</dd>
          </div>
          <div>
            <dt className="text-dim">Booking reference</dt>
            <dd className="font-mono font-medium text-ink">{ticket.booking_reference}</dd>
          </div>
        </dl>
      </div>
      <div className="flex flex-col items-center justify-center gap-3 border-t border-dashed border-line-strong p-6 md:border-t-0 md:border-l">
        {/* The QR code stays on white in both themes so scanners can read it. */}
        <img
          src={ticket.qr_svg}
          alt={`QR code for ticket ${ticket.ticket_number}`}
          className={cn('size-52 rounded bg-white p-3', inactive && 'opacity-30 grayscale')}
        />
        <p className="text-center text-xs text-dim">
          {ticket.status === 'used'
            ? `Checked in ${formatDateTime(ticket.checked_in_at)}`
            : ticket.status === 'cancelled'
              ? 'This ticket is no longer valid.'
              : 'Show this code at the entrance.'}
        </p>
      </div>
    </article>
  )
}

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
    <article className="mx-auto max-w-3xl overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:grid md:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="p-6 sm:p-8">
        <div className="flex items-start justify-between gap-3">
          <p className="text-xs font-semibold tracking-widest text-slate-400 uppercase">Admission</p>
          <StatusBadge status={ticket.status} />
        </div>
        <h2 className="mt-3 text-2xl font-semibold tracking-tight text-slate-900">{ticket.event.title}</h2>
        <dl className="mt-6 grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
          <div className="col-span-2">
            <dt className="text-slate-500">Venue</dt>
            <dd className="font-medium text-slate-900">{ticket.event.venue}</dd>
          </div>
          <div className="col-span-2">
            <dt className="text-slate-500">Date and time</dt>
            <dd className="font-medium text-slate-900">
              {formatDateTime(ticket.event.start_at)} – {formatTime(ticket.event.end_at)}
            </dd>
          </div>
          <div>
            <dt className="text-slate-500">Ticket type</dt>
            <dd className="font-medium text-slate-900">{ticket.ticket_type}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Holder</dt>
            <dd className="font-medium text-slate-900">{ticket.holder_name || '—'}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Ticket number</dt>
            <dd className="font-mono font-medium text-slate-900">{ticket.ticket_number}</dd>
          </div>
          <div>
            <dt className="text-slate-500">Booking reference</dt>
            <dd className="font-mono font-medium text-slate-900">{ticket.booking_reference}</dd>
          </div>
        </dl>
      </div>
      <div className="flex flex-col items-center justify-center gap-3 border-t border-dashed border-slate-300 bg-slate-50 p-6 md:border-t-0 md:border-l">
        <img
          src={ticket.qr_svg}
          alt={`QR code for ticket ${ticket.ticket_number}`}
          className={cn('size-52 rounded-lg bg-white p-2', inactive && 'opacity-30 grayscale')}
        />
        <p className="text-center text-xs text-slate-500">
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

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
    <article className="mx-auto max-w-3xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-lift md:grid md:grid-cols-[minmax(0,1fr)_17rem]">
      <div className="relative">
        <div className="relative overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-brand-900 px-6 py-5 text-white sm:px-8">
          <div aria-hidden="true" className="bg-dots absolute inset-0 opacity-70" />
          <div className="relative flex items-center justify-between gap-3">
            <p className="text-xs font-semibold tracking-widest text-brand-100 uppercase">Admission · {ticket.ticket_type}</p>
            <span className="rounded-full bg-white p-px"><StatusBadge status={ticket.status} /></span>
          </div>
          <h2 className="relative mt-2 text-2xl font-bold tracking-tight">{ticket.event.title}</h2>
        </div>
        <div className="p-6 sm:px-8">
        <dl className="grid grid-cols-2 gap-x-6 gap-y-4 text-sm">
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
      </div>
      <div className="flex flex-col items-center justify-center gap-3 border-t-2 border-dashed border-slate-200 bg-slate-50 p-6 md:border-t-0 md:border-l-2">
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

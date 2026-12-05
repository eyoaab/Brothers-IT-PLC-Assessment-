import { useQuery } from '@tanstack/react-query'
import { useParams } from 'react-router-dom'
import { queryKeys, ticketsApi, type TicketDetail } from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { BrandMark } from '@/components/layout/BrandMark'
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

const day = new Intl.DateTimeFormat(undefined, { weekday: 'short', day: 'numeric', month: 'short', year: 'numeric' })

const STATUS_PILL: Record<string, string> = {
  valid: 'bg-success-soft text-success',
  used: 'bg-muted text-dim',
  cancelled: 'bg-danger-soft text-danger',
}

function Detail({ label, value, accent = true, mono = false }: { label: string; value: string; accent?: boolean; mono?: boolean }) {
  return (
    <div className="min-w-0">
      <dt className={cn('text-[10px] font-bold tracking-[0.12em] uppercase', accent ? 'text-[#ffa116]' : 'text-white/50')}>{label}</dt>
      <dd className={cn('mt-1 truncate text-sm font-semibold text-white', mono && 'font-mono')}>{value}</dd>
    </div>
  )
}

/**
 * The ticket as a boarding pass, matching the downloadable PDF: a dark main part
 * with the event details and a white tear-off stub with the QR code. The stub
 * stays white in both themes so scanners can read the code.
 */
export function ETicket({ ticket }: { ticket: TicketDetail }) {
  const inactive = ticket.status !== 'valid'
  const start = new Date(ticket.event.start_at)
  return (
    <article className="relative mx-auto max-w-4xl overflow-hidden rounded-xl shadow-popover md:grid md:grid-cols-[minmax(0,1fr)_17rem]">
      {/* Main part */}
      <div
        className="relative overflow-hidden bg-[#1a1a1a] p-6 text-white sm:p-8"
        style={{
          backgroundImage:
            'radial-gradient(110% 90% at 100% 0%, #5c3d12, transparent 60%), radial-gradient(80% 70% at 0% 100%, #0f3b36, transparent 65%)',
        }}
      >
        <span aria-hidden="true" className="absolute -right-24 -bottom-24 size-80 rounded-full border border-white/5" />
        <span aria-hidden="true" className="absolute -right-12 -bottom-12 size-56 rounded-full border border-white/5" />

        <div className="relative flex items-center justify-between gap-3">
          <span className="flex items-center gap-2">
            <BrandMark className="size-7" />
            <span className="text-[15px] font-bold">
              Brothers<span className="text-[#ffa116]">Tickets</span>
            </span>
          </span>
          <span className="rounded-full bg-white/10 px-3 py-1 text-[10px] font-bold tracking-[0.12em] uppercase">{ticket.ticket_type}</span>
        </div>

        <h2 className="relative mt-6 text-2xl leading-tight font-bold tracking-tight sm:text-3xl">{ticket.event.title}</h2>

        <dl className="relative mt-7 grid grid-cols-2 gap-x-6 gap-y-5">
          <Detail label="Date" value={day.format(start)} />
          <Detail label="Time" value={`${formatTime(ticket.event.start_at)} – ${formatTime(ticket.event.end_at)}`} />
          <div className="col-span-2">
            <Detail label="Venue" value={ticket.event.venue} />
          </div>
        </dl>

        <dl className="relative mt-6 grid grid-cols-2 gap-x-6 gap-y-4 border-t border-white/10 pt-5 sm:grid-cols-3">
          <Detail label="Ticket holder" value={ticket.holder_name || '—'} accent={false} />
          <Detail label="Booking" value={ticket.booking_reference} accent={false} mono />
          <Detail label="Ticket type" value={ticket.ticket_type} accent={false} />
        </dl>

        {inactive && (
          <span
            aria-hidden="true"
            className={cn(
              'pointer-events-none absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 rotate-[-14deg] rounded-lg border-4 px-5 py-1 text-4xl font-black tracking-[0.2em] uppercase opacity-80 sm:text-5xl',
              ticket.status === 'used' ? 'border-white/60 text-white/60' : 'border-[#ff375f] text-[#ff375f]',
            )}
          >
            {ticket.status}
          </span>
        )}
      </div>

      {/* Perforation with notches: horizontal on phones, vertical from md up. */}
      <div aria-hidden="true" className="relative h-0 md:hidden">
        <span className="absolute top-0 left-0 size-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-canvas" />
        <span className="absolute top-0 right-0 size-6 translate-x-1/2 -translate-y-1/2 rounded-full bg-canvas" />
        <span className="absolute inset-x-6 top-0 border-t-2 border-dashed border-[#d4d4d8]" />
      </div>

      {/* Stub */}
      <div className="relative flex flex-col items-center bg-white px-6 py-7 text-center text-[#1a1a1a]">
        <span aria-hidden="true" className="absolute top-0 left-0 hidden size-6 -translate-x-1/2 -translate-y-1/2 rounded-full bg-canvas md:block" />
        <span aria-hidden="true" className="absolute bottom-0 left-0 hidden size-6 -translate-x-1/2 translate-y-1/2 rounded-full bg-canvas md:block" />
        <span aria-hidden="true" className="absolute inset-y-6 left-0 hidden border-l-2 border-dashed border-[#d4d4d8] md:block" />

        <p className="text-[10px] font-bold tracking-[0.16em] text-[#ff8400] uppercase">Admit one</p>
        <p className="mt-1 text-lg font-bold">{ticket.ticket_type}</p>
        <p className="text-xs text-[#71717a]">
          {day.format(start)} · {formatTime(ticket.event.start_at)}
        </p>

        {/* QR with scanner corners. */}
        <div className="relative mt-5 p-2.5">
          {['top-0 left-0 border-t-2 border-l-2', 'top-0 right-0 border-t-2 border-r-2', 'bottom-0 left-0 border-b-2 border-l-2', 'right-0 bottom-0 border-r-2 border-b-2'].map((corner) => (
            <span key={corner} aria-hidden="true" className={cn('absolute size-5 rounded-[3px] border-[#ffa116]', corner)} />
          ))}
          <img src={ticket.qr_svg} alt={`QR code for ticket ${ticket.ticket_number}`} className={cn('size-44 bg-white', inactive && 'opacity-25 grayscale')} />
        </div>

        <p className="mt-3 font-mono text-sm font-bold tracking-wider">{ticket.ticket_number}</p>
        <span className={cn('mt-3 rounded-full px-3 py-1 text-[10px] font-bold tracking-[0.12em] uppercase', STATUS_PILL[ticket.status] ?? STATUS_PILL.valid)}>
          {ticket.status}
        </span>
        <p className="mt-3 text-xs text-[#71717a]">
          {ticket.status === 'used'
            ? `Checked in ${formatDateTime(ticket.checked_in_at)}`
            : ticket.status === 'cancelled'
              ? 'This ticket is no longer valid.'
              : 'Scan at the entrance'}
        </p>
      </div>
    </article>
  )
}

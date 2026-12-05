import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { bookingsApi, eventsApi, queryKeys, type EventDetail } from '@/api'
import { useAuth } from '@/auth/useAuth'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/buttonClass'
import { Card, CardHeader } from '@/components/ui/Card'
import { Icon, IconChip, type IconGlyph } from '@/components/ui/Icon'
import { QueryView } from '@/components/ui/QueryView'
import { Alert, EmptyState, MutationError } from '@/components/ui/States'
import { formatMoney, formatTime } from '@/lib/format'
import { estimateTotal, toOrderLines, type Quantities } from '../orders/order'
import { TicketQuantityPicker } from '../orders/TicketQuantityPicker'
import { CATEGORY_META } from './categories'
import { EventCover } from './EventCover'

export function EventDetailPage() {
  const id = Number(useParams().id)
  const query = useQuery({ queryKey: queryKeys.events.detail(id), queryFn: () => eventsApi.get(id) })
  return (
    <QueryView query={query} loadingLabel="Loading event…">
      {(event) => <EventDetailView event={event} />}
    </QueryView>
  )
}

const longDate = new Intl.DateTimeFormat(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })

/** One fact (date, time, venue) as a small tile with an icon. */
function InfoTile({ icon, label, value, detail }: { icon: IconGlyph; label: string; value: string; detail?: string }) {
  return (
    <div className="flex items-start gap-3 rounded-2xl border border-line bg-surface p-4">
      <IconChip name={icon} />
      <div className="min-w-0">
        <dt className="text-xs font-medium text-dim">{label}</dt>
        <dd className="mt-0.5 text-sm font-semibold text-ink">{value}</dd>
        {detail && <dd className="text-xs text-dim">{detail}</dd>}
      </div>
    </div>
  )
}

function EventDetailView({ event }: { event: EventDetail }) {
  const meta = CATEGORY_META[event.category]
  const start = new Date(event.start_at)
  const hours = Math.round((new Date(event.end_at).getTime() - start.getTime()) / 36e5)
  return (
    <div>
      <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-dim transition-colors hover:text-ink">
        <Icon name="arrow-left" className="size-4" />
        All events
      </Link>

      {/* Hero: cover with the title over a dark fade. */}
      <section className="relative mb-8 overflow-hidden rounded-3xl bg-panel">
        <div className="h-64 sm:h-80">
          <EventCover event={event} />
        </div>
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" aria-hidden="true" />
        <div className="absolute inset-x-0 bottom-0 p-5 sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white/15 px-3 py-1 text-xs font-medium text-white backdrop-blur-sm">
              <Icon name={meta.icon} className="size-3.5" />
              {meta.label}
            </span>
            {event.status !== 'published' && (
              <span className="rounded-lg bg-surface px-2 py-1">
                <StatusBadge status={event.status} />
              </span>
            )}
          </div>
          <h1 className="mt-3 max-w-3xl text-3xl leading-tight font-bold tracking-tight text-white sm:text-4xl">{event.title}</h1>
          <p className="mt-2 flex items-center gap-1.5 text-sm text-white/80">
            <Icon name="building" className="size-4" />
            by {event.organizer.organization_name}
          </p>
        </div>
      </section>

      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <article className="space-y-6">
          <dl className="grid gap-3 sm:grid-cols-3">
            <InfoTile icon="calendar" label="Date" value={longDate.format(start)} />
            <InfoTile
              icon="clock"
              label="Time"
              value={`${formatTime(event.start_at)} – ${formatTime(event.end_at)}`}
              detail={hours > 0 ? `About ${hours} ${hours === 1 ? 'hour' : 'hours'}` : undefined}
            />
            <InfoTile icon="map-pin" label="Venue" value={event.venue} />
          </dl>

          <Card>
            <CardHeader icon="info" title="About this event" />
            <p className="px-5 pb-5 text-sm leading-7 whitespace-pre-line text-dim">{event.description}</p>
          </Card>

          <Card className="flex items-center gap-4 p-5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-panel text-sm font-semibold text-highlight">
              {event.organizer.organization_name.slice(0, 2).toUpperCase()}
            </span>
            <div className="min-w-0">
              <p className="text-xs text-dim">Organized by</p>
              <p className="truncate font-semibold text-ink">{event.organizer.organization_name}</p>
            </div>
          </Card>
        </article>
        <aside className="lg:sticky lg:top-24 lg:self-start">
          <TicketPanel event={event} />
        </aside>
      </div>
    </div>
  )
}

function TicketPanel({ event }: { event: EventDetail }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const [quantities, setQuantities] = useState<Quantities>({})
  const summary = estimateTotal(event.ticket_types, quantities)

  const book = useMutation({
    mutationFn: () => bookingsApi.create(event.id, toOrderLines(quantities)),
    onSuccess: (booking) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all })
      navigate(`/app/bookings/${booking.id}`)
    },
  })

  if (event.status === 'cancelled') {
    return (
      <Card className="p-5">
        <Alert tone="error">This event was cancelled. Paid bookings have been refunded.</Alert>
      </Card>
    )
  }
  if (event.ticket_types.length === 0) {
    return (
      <Card>
        <EmptyState icon="ticket" title="No tickets yet" message="The organizer has not released tickets for this event." />
      </Card>
    )
  }

  const canBuy = user?.role === 'attendee'
  return (
    <Card className="overflow-hidden">
      <CardHeader icon="ticket" title="Tickets" description="Choose how many of each type." />
      <div className="px-5">
        <TicketQuantityPicker ticketTypes={event.ticket_types} quantities={quantities} onChange={setQuantities} disabled={!canBuy || book.isPending} />
      </div>
      <div className="space-y-3 border-t border-line bg-surface-2 px-5 py-4">
        <div className="flex items-center justify-between rounded-xl bg-panel px-4 py-3 text-panel-fg">
          <span className="text-sm text-panel-dim">
            {summary.tickets} {summary.tickets === 1 ? 'ticket' : 'tickets'}
          </span>
          <span className="text-xl font-bold tabular-nums">{formatMoney(summary.total)}</span>
        </div>
        <MutationError error={book.error} />
        {!user ? (
          <Link to="/login" state={{ from: `/events/${event.id}` }} className={buttonClass({ block: true, size: 'lg' })}>
            Sign in to buy tickets
          </Link>
        ) : canBuy ? (
          <Button block size="lg" disabled={summary.tickets === 0} loading={book.isPending} onClick={() => book.mutate()}>
            Continue to checkout
          </Button>
        ) : (
          <Alert tone="info">Online purchases are made with an attendee account.</Alert>
        )}
        <p className="flex gap-2 text-xs leading-5 text-dim">
          <Icon name="clock" className="mt-0.5 size-3.5" />
          The final price is confirmed on the next step. Tickets are held for you while you pay.
        </p>
      </div>
    </Card>
  )
}

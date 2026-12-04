import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { bookingsApi, eventsApi, queryKeys, type EventDetail } from '@/api'
import { useAuth } from '@/auth/useAuth'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { buttonClass } from '@/components/ui/buttonClass'
import { Card } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import { QueryView } from '@/components/ui/QueryView'
import { Alert, EmptyState, MutationError } from '@/components/ui/States'
import { formatDateTime, formatMoney, formatTime } from '@/lib/format'
import { estimateTotal, toOrderLines, type Quantities } from '../orders/order'
import { TicketQuantityPicker } from '../orders/TicketQuantityPicker'
import { CATEGORY_LABELS } from './categories'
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

function EventDetailView({ event }: { event: EventDetail }) {
  return (
    <div>
      <Link to="/" className="mb-4 inline-flex items-center gap-1.5 text-sm text-slate-500 hover:text-slate-900">
        <Icon name="arrow-left" className="size-4" />
        All events
      </Link>
      <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_24rem]">
        <article>
          {event.image && (
            <div className="mb-8 aspect-[2/1] overflow-hidden rounded-lg">
              <EventCover event={event} />
            </div>
          )}
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-sm font-medium text-slate-500">{CATEGORY_LABELS[event.category]}</span>
            {event.status !== 'published' && <StatusBadge status={event.status} />}
          </div>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-900">{event.title}</h1>
          <p className="mt-1 text-sm text-slate-500">by {event.organizer.organization_name}</p>
          <dl className="mt-6 grid gap-4 sm:grid-cols-2">
            <div className="flex gap-3">
              <Icon name="calendar" className="mt-0.5 text-slate-400" />
              <div>
                <dt className="text-sm text-slate-500">Date and time</dt>
                <dd className="text-sm font-medium text-slate-900">
                  {formatDateTime(event.start_at)} – {formatTime(event.end_at)}
                </dd>
              </div>
            </div>
            <div className="flex gap-3">
              <Icon name="map-pin" className="mt-0.5 text-slate-400" />
              <div>
                <dt className="text-sm text-slate-500">Venue</dt>
                <dd className="text-sm font-medium text-slate-900">{event.venue}</dd>
              </div>
            </div>
          </dl>
          <div className="mt-8 border-t border-slate-200 pt-6">
            <h2 className="font-semibold text-slate-900">About this event</h2>
            <p className="mt-2 text-sm leading-6 whitespace-pre-line text-slate-600">{event.description}</p>
          </div>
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
    <Card>
      <div className="border-b border-slate-100 px-5 py-4">
        <h2 className="font-semibold text-slate-900">Tickets</h2>
      </div>
      <div className="px-5">
        <TicketQuantityPicker ticketTypes={event.ticket_types} quantities={quantities} onChange={setQuantities} disabled={!canBuy || book.isPending} />
      </div>
      <div className="space-y-3 border-t border-slate-100 px-5 py-4">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-slate-500">
            {summary.tickets} {summary.tickets === 1 ? 'ticket' : 'tickets'}
          </span>
          <span className="text-lg font-semibold text-slate-900 tabular-nums">{formatMoney(summary.total)}</span>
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
        <p className="text-xs text-slate-500">
          The final price is confirmed on the next step. Tickets are held for you while you pay.
        </p>
      </div>
    </Card>
  )
}

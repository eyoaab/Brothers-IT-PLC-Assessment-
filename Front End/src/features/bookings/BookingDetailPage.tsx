import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { bookingsApi, queryKeys, type BookingDetail } from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { QueryView } from '@/components/ui/QueryView'
import { Alert, MutationError } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { useToast } from '@/components/ui/toastContext'
import { formatDateTime, formatMoney, titleCase } from '@/lib/format'
import { TicketCard } from '../tickets/TicketCard'
import { CheckoutPanel } from './CheckoutPanel'

export function BookingDetailPage() {
  const id = Number(useParams().id)
  const user = useCurrentUser()
  const query = useQuery({
    queryKey: queryKeys.bookings.detail(id),
    queryFn: () => bookingsApi.get(id),
  })
  const back =
    user.role === 'attendee'
      ? { to: '/app/bookings', label: 'My bookings' }
      : user.role === 'pos'
        ? { to: '/app/pos/sales', label: 'My sales' }
        : { to: '/app/sales', label: 'Sales' }
  return (
    <QueryView query={query} loadingLabel="Loading booking…">
      {(booking) => <BookingView booking={booking} back={back} />}
    </QueryView>
  )
}

function BookingView({ booking, back }: { booking: BookingDetail; back: { to: string; label: string } }) {
  const user = useCurrentUser()
  const notify = useToast()
  const [downloading, setDownloading] = useState(false)
  const isPayable = user.role === 'attendee' && booking.status === 'pending'
  const canRefund = (user.role === 'organizer' || user.role === 'admin') && booking.status === 'confirmed'

  const downloadAll = async () => {
    setDownloading(true)
    try {
      await bookingsApi.downloadTickets(booking.id, booking.reference)
    } catch {
      notify('Could not download the tickets.', 'error')
    } finally {
      setDownloading(false)
    }
  }

  const channel = booking.channel === 'pos' ? `Point of sale · ${booking.point_of_sale_name || 'Box office'}` : 'Online'
  const timeline = [
    { label: 'Booked', at: booking.created_at, icon: 'receipt' as const },
    booking.status === 'pending' && booking.expires_at ? { label: 'Hold expires', at: booking.expires_at, icon: 'clock' as const } : null,
    booking.confirmed_at ? { label: 'Paid and confirmed', at: booking.confirmed_at, icon: 'check-circle' as const } : null,
    booking.cancelled_at ? { label: booking.status === 'expired' ? 'Expired' : 'Cancelled', at: booking.cancelled_at, icon: 'x-circle' as const } : null,
    booking.refunded_at ? { label: 'Refunded', at: booking.refunded_at, icon: 'reset' as const } : null,
  ].filter((step) => step !== null)

  return (
    <div>
      <Link to={back.to} className="mb-4 inline-flex items-center gap-1.5 text-sm text-dim transition-colors hover:text-ink">
        <Icon name="arrow-left" className="size-4" />
        {back.label}
      </Link>

      {/* Summary band: what, when, where and how much. */}
      <section className="mb-6 overflow-hidden rounded-xl border border-line bg-panel text-panel-fg shadow-card">
        <div className="flex flex-wrap items-start justify-between gap-6 p-5 sm:p-7">
          <div className="min-w-0">
            <p className="text-xs font-medium text-panel-dim">Booking</p>
            <h1 className="mt-1 font-mono text-2xl font-bold tracking-tight sm:text-3xl">{booking.reference}</h1>
            <p className="mt-3 text-base font-semibold">{booking.event.title}</p>
            <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1.5 text-sm text-panel-dim">
              <li className="flex items-center gap-1.5">
                <Icon name="calendar" className="size-4" />
                {formatDateTime(booking.event.start_at)}
              </li>
              <li className="flex items-center gap-1.5">
                <Icon name="map-pin" className="size-4" />
                {booking.event.venue}
              </li>
            </ul>
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <span className="rounded-lg bg-surface px-2 py-1">
                <StatusBadge status={booking.status} />
              </span>
              <span className="inline-flex items-center gap-1.5 rounded-lg bg-panel-raised px-2.5 py-1 text-xs font-medium">
                <Icon name={booking.channel === 'pos' ? 'cash' : 'ticket'} className="size-3.5 text-highlight" />
                {channel}
              </span>
            </div>
          </div>
          <div className="flex flex-col items-start gap-3 sm:items-end">
            <div className="sm:text-right">
              <p className="text-xs font-medium text-panel-dim">Total</p>
              <p className="text-3xl font-bold tracking-tight text-highlight tabular-nums">{formatMoney(booking.total_amount)}</p>
              <p className="text-sm text-panel-dim">
                {booking.ticket_count} {booking.ticket_count === 1 ? 'ticket' : 'tickets'}
              </p>
            </div>
            {canRefund && <RefundButton booking={booking} />}
          </div>
        </div>
      </section>

      {booking.status === 'confirmed' && booking.channel === 'online' && user.role === 'attendee' && (
        <Alert tone="success" className="mb-6">
          Payment received. Your e-tickets are below — show the QR code at the entrance.
        </Alert>
      )}
      {booking.status === 'refunded' && (
        <Alert tone="info" className="mb-6">
          This booking was refunded{booking.refunded_at ? ` on ${formatDateTime(booking.refunded_at)}` : ''}. Its tickets are no longer valid.
        </Alert>
      )}
      {(booking.status === 'expired' || booking.status === 'cancelled') && (
        <Alert tone="warning" className="mb-6">
          This booking is {booking.status}; its tickets were released.
        </Alert>
      )}

      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="space-y-6">
          <Card className="overflow-hidden">
            <CardHeader icon="receipt" title="Order summary" description="Prices are fixed when the booking is made." />
            <Table
              caption="Booking items"
              rows={booking.items}
              rowKey={(item) => item.id}
              columns={[
                { header: 'Ticket', cell: (item) => <span className="font-medium text-ink">{item.ticket_type_name}</span> },
                { header: 'Price', align: 'right', cell: (item) => formatMoney(item.unit_price) },
                { header: 'Qty', align: 'right', cell: (item) => item.quantity },
                { header: 'Subtotal', align: 'right', cell: (item) => formatMoney(item.subtotal) },
              ]}
            />
            <div className="flex items-center justify-between border-t border-line bg-surface-2 px-5 py-4">
              <span className="text-sm text-dim">
                Total ({booking.ticket_count} {booking.ticket_count === 1 ? 'ticket' : 'tickets'})
              </span>
              <span className="text-lg font-bold text-ink tabular-nums">{formatMoney(booking.total_amount)}</span>
            </div>
          </Card>

          {booking.tickets.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader
                icon="ticket"
                title="E-tickets"
                description="Each ticket has its own QR code. Open one to show it at the door."
                actions={
                  booking.status === 'confirmed' && (
                    <Button variant="secondary" size="sm" loading={downloading} onClick={downloadAll}>
                      <Icon name="download" className="size-4" />
                      Download PDF
                    </Button>
                  )
                }
              />
              <div className="divide-y divide-line border-t border-line">
                {booking.tickets.map((ticket) => (
                  <TicketCard key={ticket.id} ticket={ticket} />
                ))}
              </div>
            </Card>
          )}
        </div>

        <div className="space-y-6">
          {isPayable && <CheckoutPanel booking={booking} />}

          <Card>
            <CardHeader icon="user" title="Customer" />
            <dl className="space-y-3 px-5 pb-5 text-sm">
              {[
                ['Name', booking.customer_name || '—'],
                ['Email', booking.customer_email || '—'],
                ['Phone', booking.customer_phone || '—'],
                ['Sold by', booking.point_of_sale_name || 'Online'],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4">
                  <dt className="text-dim">{label}</dt>
                  <dd className="truncate text-right font-medium text-ink">{value}</dd>
                </div>
              ))}
            </dl>
          </Card>

          <Card>
            <CardHeader icon="clock" title="Timeline" />
            <ol className="relative mx-5 mb-5 space-y-4 border-l border-line pl-5">
              {timeline.map((step) => (
                <li key={step.label} className="relative">
                  <span className="absolute top-0 -left-[33px] flex size-6 items-center justify-center rounded-full bg-accent-soft text-accent ring-4 ring-surface">
                    <Icon name={step.icon} className="size-3.5" />
                  </span>
                  <p className="text-sm font-medium text-ink">{step.label}</p>
                  <p className="text-xs text-dim">{formatDateTime(step.at)}</p>
                </li>
              ))}
            </ol>
          </Card>

          {booking.payments.length > 0 && (
            <Card className="overflow-hidden">
              <CardHeader icon="cash" title="Payments" />
              <ul className="divide-y divide-line border-t border-line text-sm">
                {booking.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div className="min-w-0">
                      <p className="truncate font-mono text-xs text-ink">{payment.reference}</p>
                      <p className="text-xs text-dim">
                        {titleCase(payment.method)} · {formatDateTime(payment.processed_at ?? payment.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-semibold tabular-nums">{formatMoney(payment.amount)}</p>
                      <StatusBadge status={payment.status} />
                    </div>
                  </li>
                ))}
              </ul>
            </Card>
          )}
        </div>
      </div>
    </div>
  )
}

function RefundButton({ booking }: { booking: BookingDetail }) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [open, setOpen] = useState(false)
  const [reason, setReason] = useState('')
  const refund = useMutation({
    mutationFn: () => bookingsApi.refund(booking.id, reason),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      notify(`Booking ${booking.reference} refunded.`)
      setOpen(false)
    },
  })
  return (
    <>
      <Button variant="secondary" size="sm" onClick={() => setOpen(true)}>
        Refund
      </Button>
      <Dialog
        open={open}
        onClose={() => setOpen(false)}
        title={`Refund ${booking.reference}?`}
        icon="receipt"
        tone="danger"
        description={`${formatMoney(booking.total_amount)} is returned to the customer and its tickets stop working. This cannot be undone.`}
        footer={
          <>
            <Button variant="ghost" onClick={() => setOpen(false)}>
              Keep booking
            </Button>
            <Button variant="danger" loading={refund.isPending} onClick={() => refund.mutate()}>
              Refund booking
            </Button>
          </>
        }
      >
        <div className="space-y-3">
          <MutationError error={refund.error} />
          <TextField label="Reason" hint="Optional; shared with the customer." value={reason} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Dialog>
    </>
  )
}

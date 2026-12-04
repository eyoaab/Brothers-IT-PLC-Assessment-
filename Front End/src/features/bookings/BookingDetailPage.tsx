import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { bookingsApi, queryKeys, type BookingDetail } from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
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

  return (
    <div>
      <PageHeader
        back={back}
        title={<span className="font-mono">{booking.reference}</span>}
        description={`${booking.event.title} · ${formatDateTime(booking.event.start_at)}`}
        actions={
          <>
            <StatusBadge status={booking.channel} />
            <StatusBadge status={booking.status} />
            {canRefund && <RefundButton booking={booking} />}
          </>
        }
      />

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
          <Card>
            <CardHeader title="Booking summary" description={`${booking.event.venue}`} />
            <Table
              caption="Booking items"
              rows={booking.items}
              rowKey={(item) => item.id}
              columns={[
                { header: 'Ticket', cell: (item) => <span className="font-medium text-slate-900">{item.ticket_type_name}</span> },
                { header: 'Price', align: 'right', cell: (item) => formatMoney(item.unit_price) },
                { header: 'Qty', align: 'right', cell: (item) => item.quantity },
                { header: 'Subtotal', align: 'right', cell: (item) => formatMoney(item.subtotal) },
              ]}
            />
            <div className="flex items-center justify-between border-t border-slate-100 px-5 py-4">
              <span className="text-sm text-slate-500">Total ({booking.ticket_count} tickets)</span>
              <span className="text-lg font-semibold tabular-nums">{formatMoney(booking.total_amount)}</span>
            </div>
          </Card>

          {booking.tickets.length > 0 && (
            <Card>
              <CardHeader
                title="E-tickets"
                description="Each ticket has its own QR code."
                actions={
                  booking.status === 'confirmed' && (
                    <Button variant="secondary" size="sm" loading={downloading} onClick={downloadAll}>
                      <Icon name="download" className="size-4" />
                      Download PDF
                    </Button>
                  )
                }
              />
              <div className="divide-y divide-slate-100">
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
            <CardHeader title="Details" />
            <dl className="divide-y divide-slate-100 text-sm">
              {[
                ['Customer', booking.customer_name || '—'],
                ['Email', booking.customer_email || '—'],
                ['Phone', booking.customer_phone || '—'],
                ['Sold by', booking.point_of_sale_name || 'Online'],
                ['Created', formatDateTime(booking.created_at)],
                ['Confirmed', formatDateTime(booking.confirmed_at)],
              ].map(([label, value]) => (
                <div key={label} className="flex justify-between gap-4 px-5 py-2.5">
                  <dt className="text-slate-500">{label}</dt>
                  <dd className="truncate text-right text-slate-900">{value}</dd>
                </div>
              ))}
            </dl>
            {booking.payments.length > 0 && (
              <>
              <h3 className="border-t border-slate-200 px-5 pt-5 pb-2 text-sm font-semibold text-slate-900">Payments</h3>
              <ul className="divide-y divide-slate-100 text-sm">
                {booking.payments.map((payment) => (
                  <li key={payment.id} className="flex items-center justify-between gap-3 px-5 py-3">
                    <div>
                      <p className="font-mono text-xs text-slate-700">{payment.reference}</p>
                      <p className="text-xs text-slate-500">
                        {titleCase(payment.method)} · {formatDateTime(payment.processed_at ?? payment.created_at)}
                      </p>
                    </div>
                    <div className="text-right">
                      <p className="font-medium tabular-nums">{formatMoney(payment.amount)}</p>
                      <StatusBadge status={payment.status} />
                    </div>
                  </li>
                ))}
              </ul>
              </>
            )}
          </Card>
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

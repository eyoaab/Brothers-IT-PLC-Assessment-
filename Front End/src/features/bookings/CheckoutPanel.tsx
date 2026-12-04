import { useMutation, useQueryClient } from '@tanstack/react-query'
import { bookingsApi, queryKeys, type BookingDetail } from '@/api'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Alert, MutationError } from '@/components/ui/States'
import { useToast } from '@/components/ui/toastContext'
import { formatMoney } from '@/lib/format'
import { HoldCountdown } from './HoldCountdown'

/**
 * Simulated payment for a pending online booking. The amount is whatever the
 * server computed for the booking; the client only chooses the outcome.
 */
export function CheckoutPanel({ booking }: { booking: BookingDetail }) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const openPayment = booking.payments.find((p) => p.status === 'pending')
  const lastFailure = booking.payments.find((p) => p.status === 'failed')

  const refresh = () => {
    queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all })
    queryClient.invalidateQueries({ queryKey: queryKeys.payments })
    queryClient.invalidateQueries({ queryKey: queryKeys.tickets.all })
    queryClient.invalidateQueries({ queryKey: queryKeys.events.all })
  }

  const start = useMutation({ mutationFn: () => bookingsApi.startPayment(booking.id), onSuccess: refresh })
  const simulate = useMutation({
    mutationFn: ({ paymentId, outcome }: { paymentId: number; outcome: 'success' | 'failure' }) =>
      bookingsApi.simulatePayment(paymentId, outcome),
    onSuccess: (payment) => {
      notify(payment.status === 'succeeded' ? 'Payment successful — your tickets are ready.' : 'Payment failed.', payment.status === 'succeeded' ? 'success' : 'error')
      refresh()
    },
  })
  const cancel = useMutation({
    mutationFn: () => bookingsApi.cancel(booking.id),
    onSuccess: () => {
      notify('Booking cancelled. The tickets were released.')
      refresh()
    },
  })

  return (
    <Card>
      <CardHeader
        title="Payment"
        description={
          booking.expires_at ? (
            <>
              Tickets held for <HoldCountdown expiresAt={booking.expires_at} />
            </>
          ) : undefined
        }
      />
      <CardBody className="space-y-4">
        <div className="flex items-baseline justify-between">
          <span className="text-sm text-slate-500">Amount due</span>
          <span className="text-2xl font-semibold tracking-tight tabular-nums">{formatMoney(booking.total_amount)}</span>
        </div>
        {lastFailure && !openPayment && (
          <Alert tone="error">
            Last payment failed{lastFailure.failure_reason ? `: ${lastFailure.failure_reason}` : '.'} You can try again.
          </Alert>
        )}
        <MutationError error={start.error ?? simulate.error ?? cancel.error} />

        {openPayment ? (
          <div className="space-y-3 rounded-lg border border-dashed border-slate-300 bg-slate-50 p-4">
            <div>
              <p className="text-sm font-medium text-slate-900">Simulated payment gateway</p>
              <p className="text-xs text-slate-500">
                Payment {openPayment.reference} · {formatMoney(openPayment.amount)}. Choose the result the gateway returns.
              </p>
            </div>
            <div className="grid gap-2 sm:grid-cols-2">
              <Button
                variant="success"
                loading={simulate.isPending && simulate.variables?.outcome === 'success'}
                disabled={simulate.isPending}
                onClick={() => simulate.mutate({ paymentId: openPayment.id, outcome: 'success' })}
              >
                Complete payment
              </Button>
              <Button
                variant="secondary"
                loading={simulate.isPending && simulate.variables?.outcome === 'failure'}
                disabled={simulate.isPending}
                onClick={() => simulate.mutate({ paymentId: openPayment.id, outcome: 'failure' })}
              >
                Fail payment
              </Button>
            </div>
          </div>
        ) : (
          <Button block size="lg" loading={start.isPending} onClick={() => start.mutate()}>
            Pay {formatMoney(booking.total_amount)}
          </Button>
        )}
        <Button block variant="ghost" loading={cancel.isPending} disabled={simulate.isPending} onClick={() => cancel.mutate()}>
          Cancel booking
        </Button>
      </CardBody>
    </Card>
  )
}

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link } from 'react-router-dom'
import { z } from 'zod'
import { posApi, queryKeys, staffEventsApi, type AssignedEventWithTicketTypes, type BookingDetail } from '@/api'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { TextField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryView } from '@/components/ui/QueryView'
import { Alert, EmptyState, MutationError } from '@/components/ui/States'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney } from '@/lib/format'
import { estimateTotal, toOrderLines, type Quantities } from '../orders/order'
import { TicketQuantityPicker } from '../orders/TicketQuantityPicker'
import { TicketCard } from '../tickets/TicketCard'

const customerSchema = z.object({
  customer_name: z.string().max(200),
  customer_email: z.union([z.literal(''), z.email('Enter a valid email address.')]),
  customer_phone: z.string().max(32),
})
type Customer = z.infer<typeof customerSchema>

/** Box-office sale: pick an assigned event, ticket quantities, record the cash payment. */
export function PosSellPage() {
  const query = useQuery({ queryKey: queryKeys.pos.events, queryFn: staffEventsApi.pos })
  const [eventId, setEventId] = useState<number | null>(null)
  const [sale, setSale] = useState<BookingDetail | null>(null)

  if (sale) return <SaleReceipt sale={sale} onNext={() => setSale(null)} />

  return (
    <div>
      <PageHeader title="Sell tickets" description="Cash sales for the events assigned to this desk." />
      <QueryView query={query} loadingLabel="Loading your events…">
        {(data) => {
          if (data.results.length === 0) {
            return (
              <Card>
                <EmptyState icon="calendar" title="No events assigned" message="Ask your organizer to assign this point-of-sale account to an event." />
              </Card>
            )
          }
          const selected = data.results.find((e) => e.id === eventId) ?? data.results[0]
          return (
            <div className="grid gap-6 lg:grid-cols-[18rem_minmax(0,1fr)]">
              <Card className="self-start">
                <CardHeader title="Event" />
                <ul className="divide-y divide-slate-100">
                  {data.results.map((event) => (
                    <li key={event.id}>
                      <button
                        type="button"
                        onClick={() => setEventId(event.id)}
                        aria-pressed={selected?.id === event.id}
                        className={cn('w-full px-5 py-3 text-left transition-colors', selected?.id === event.id ? 'bg-brand-50 text-brand-800 shadow-[inset_3px_0_0_var(--color-brand-600)]' : 'hover:bg-slate-50')}
                      >
                        <p className="truncate text-sm font-medium">{event.title}</p>
                        <p className={cn('text-xs', selected?.id === event.id ? 'text-brand-600' : 'text-slate-500')}>{formatDateTime(event.start_at)}</p>
                      </button>
                    </li>
                  ))}
                </ul>
              </Card>
              {selected ? (
                <SaleForm key={selected.id} event={selected} onSold={setSale} />
              ) : (
                <Card>
                  <EmptyState icon="calendar" title="Choose an event" message="Select the event you are selling tickets for." />
                </Card>
              )}
            </div>
          )
        }}
      </QueryView>
    </div>
  )
}

function SaleForm({ event, onSold }: { event: AssignedEventWithTicketTypes; onSold: (sale: BookingDetail) => void }) {
  const queryClient = useQueryClient()
  const [quantities, setQuantities] = useState<Quantities>({})
  const summary = estimateTotal(event.ticket_types, quantities)
  const form = useForm<Customer>({ resolver: zodResolver(customerSchema), defaultValues: { customer_name: '', customer_email: '', customer_phone: '' } })

  const sell = useMutation({
    mutationFn: (customer: Customer) => posApi.sell({ event: event.id, items: toOrderLines(quantities), ...customer }),
    onSuccess: (sale) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.pos.events })
      queryClient.invalidateQueries({ queryKey: ['pos', 'sales'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      onSold(sale)
    },
  })

  return (
    <form onSubmit={form.handleSubmit((customer) => sell.mutate(customer))} className="space-y-6" noValidate>
      <Card>
        <CardHeader title={event.title} description={`${event.venue} · ${formatDateTime(event.start_at)}`} />
        <div className="px-5">
          {event.ticket_types.length === 0 ? (
            <EmptyState icon="ticket" title="No ticket types" message="The organizer has not configured tickets yet." />
          ) : (
            <TicketQuantityPicker ticketTypes={event.ticket_types} quantities={quantities} onChange={setQuantities} disabled={sell.isPending} />
          )}
        </div>
      </Card>
      <Card>
        <CardHeader title="Customer" description="Optional. With an email address the customer also receives the e-tickets." />
        <CardBody className="grid gap-4 sm:grid-cols-3">
          <TextField label="Name" error={form.formState.errors.customer_name?.message} {...form.register('customer_name')} />
          <TextField label="Email" type="email" error={form.formState.errors.customer_email?.message} {...form.register('customer_email')} />
          <TextField label="Phone" type="tel" error={form.formState.errors.customer_phone?.message} {...form.register('customer_phone')} />
        </CardBody>
      </Card>
      <Card>
        <CardBody className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm text-slate-500">
              Collect in cash · {summary.tickets} {summary.tickets === 1 ? 'ticket' : 'tickets'}
            </p>
            <p className="text-2xl font-semibold tracking-tight tabular-nums">{formatMoney(summary.total)}</p>
            <p className="text-xs text-slate-500">The server confirms the final amount when the sale is recorded.</p>
          </div>
          <Button type="submit" size="lg" disabled={summary.tickets === 0} loading={sell.isPending}>
            <Icon name="cash" />
            Record cash sale
          </Button>
        </CardBody>
        {sell.error ? (
          <div className="px-5 pb-5">
            <MutationError error={sell.error} />
          </div>
        ) : null}
      </Card>
    </form>
  )
}

function SaleReceipt({ sale, onNext }: { sale: BookingDetail; onNext: () => void }) {
  return (
    <div className="mx-auto max-w-2xl">
      <Alert tone="success" className="mb-6">
        Sale recorded — {formatMoney(sale.total_amount)} received in cash. {sale.ticket_count} e-tickets issued.
      </Alert>
      <Card>
        <CardHeader
          title={<span className="font-mono">{sale.reference}</span>}
          description={`${sale.event.title} · ${formatDateTime(sale.event.start_at)}`}
          actions={<ButtonLink to={`/app/bookings/${sale.id}`} variant="secondary" size="sm">Print / download</ButtonLink>}
        />
        <CardBody className="grid gap-3 sm:grid-cols-2">
          {sale.tickets.map((ticket) => (
            <TicketCard key={ticket.id} ticket={ticket} />
          ))}
        </CardBody>
      </Card>
      <div className="mt-6 flex flex-wrap justify-between gap-3">
        <Link to="/app/pos/sales" className="text-sm text-slate-500 hover:text-slate-900">
          View sales history
        </Link>
        <Button onClick={onNext}>New sale</Button>
      </div>
    </div>
  )
}

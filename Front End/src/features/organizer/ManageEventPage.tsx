import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { eventsApi, queryKeys, type EventDetail, type TicketTypeRow } from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { Badge, StatusBadge } from '@/components/ui/Badge'
import { Button, ButtonLink } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { TextField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryView } from '@/components/ui/QueryView'
import { Stat, StatGrid } from '@/components/ui/Stat'
import { Alert, EmptyState, MutationError } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { useToast } from '@/components/ui/toastContext'
import { formatDateTime, formatMoney, formatTime } from '@/lib/format'
import { TicketTypeDialog } from './TicketTypeDialog'

export function ManageEventPage() {
  const id = Number(useParams().id)
  const query = useQuery({ queryKey: queryKeys.events.detail(id), queryFn: () => eventsApi.get(id) })
  return <QueryView query={query}>{(event) => <ManageEvent event={event} />}</QueryView>
}

function ManageEvent({ event }: { event: EventDetail }) {
  const user = useCurrentUser()
  const queryClient = useQueryClient()
  const notify = useToast()
  const isOwner = user.role === 'organizer'
  const editable = isOwner && event.status !== 'cancelled'
  const [cancelOpen, setCancelOpen] = useState(false)

  const ticketTypes = useQuery({ queryKey: queryKeys.events.ticketTypes(event.id), queryFn: () => eventsApi.ticketTypes(event.id) })
  const stats = useQuery({ queryKey: queryKeys.events.stats(event.id), queryFn: () => eventsApi.stats(event.id) })

  const publish = useMutation({
    mutationFn: () => eventsApi.publish(event.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all })
      notify('Event published. Tickets are on sale.')
    },
  })

  return (
    <div>
      <PageHeader
        back={{ to: '/app/events', label: 'Events' }}
        title={event.title}
        description={`${event.venue} · ${formatDateTime(event.start_at)} – ${formatTime(event.end_at)}`}
        actions={
          <>
            <StatusBadge status={event.status} />
            {event.status === 'published' && (
              <ButtonLink to={`/events/${event.id}`} variant="ghost" size="sm">
                Public page
              </ButtonLink>
            )}
            {editable && (
              <ButtonLink to={`/app/events/${event.id}/edit`} variant="secondary" size="sm">
                Edit
              </ButtonLink>
            )}
            {isOwner && event.status === 'draft' && (
              <Button size="sm" loading={publish.isPending} onClick={() => publish.mutate()}>
                Publish
              </Button>
            )}
            {event.status !== 'cancelled' && (
              <Button variant="danger" size="sm" onClick={() => setCancelOpen(true)}>
                Cancel event
              </Button>
            )}
          </>
        }
      />
      <MutationError error={publish.error} />
      {event.status === 'draft' && (
        <Alert tone="info" className="mb-6">
          This event is a draft and not visible to attendees. Add at least one ticket type, then publish it.
        </Alert>
      )}
      {event.status === 'cancelled' && (
        <Alert tone="warning" className="mb-6">
          Cancelled {formatDateTime(event.cancelled_at)}. Sales are closed and paid bookings were refunded.
        </Alert>
      )}

      <QueryView query={stats}>
        {(s) => (
          <StatGrid className="mb-6">
            <Stat label="Gross revenue" value={formatMoney(s.gross_revenue)} emphasis />
            <Stat label="Tickets sold" value={s.tickets_sold} hint={`${s.online_sales.tickets} online · ${s.pos_sales.tickets} at POS`} />
            <Stat label="Checked in" value={s.tickets_checked_in} hint={s.tickets_sold ? `${Math.round((s.tickets_checked_in / s.tickets_sold) * 100)}% attendance` : undefined} />
            <Stat label="Still available" value={event.tickets_available} />
          </StatGrid>
        )}
      </QueryView>

      <Card className="mb-6">
        <CardHeader
          title="Ticket types"
          description="Prices and stock are enforced by the server on every sale."
          actions={editable && <AddTicketTypeButton event={event} />}
        />
        <QueryView query={ticketTypes}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="ticket" title="No ticket types yet" message="Add Regular, VIP or Early Bird tickets with their price and quantity." />
            ) : (
              <TicketTypesTable event={event} rows={data.results} editable={editable} revenue={stats.data?.ticket_types} />
            )
          }
        </QueryView>
      </Card>

      <div className="flex flex-wrap gap-3 text-sm">
        <Link to={`/app/sales?event=${event.id}`} className="inline-flex items-center gap-1.5 text-dim hover:text-ink">
          <Icon name="receipt" className="size-4" /> View sales for this event
        </Link>
      </div>

      <CancelEventDialog event={event} open={cancelOpen} onClose={() => setCancelOpen(false)} />
    </div>
  )
}

function AddTicketTypeButton({ event }: { event: EventDetail }) {
  const [open, setOpen] = useState(false)
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        <Icon name="plus" className="size-4" />
        Add ticket type
      </Button>
      {open && <TicketTypeDialog event={event} open onClose={() => setOpen(false)} />}
    </>
  )
}

function TicketTypesTable({ event, rows, editable, revenue }: {
  event: EventDetail
  rows: TicketTypeRow[]
  editable: boolean
  revenue?: Array<{ id: number; revenue: string; checked_in: number }>
}) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [editing, setEditing] = useState<TicketTypeRow | null>(null)
  const remove = useMutation({
    mutationFn: (id: number) => eventsApi.deleteTicketType(event.id, id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all })
      notify('Ticket type deleted.')
    },
    onError: () => notify('Ticket types that have sales cannot be deleted.', 'error'),
  })
  const byId = new Map(revenue?.map((r) => [r.id, r]))
  return (
    <>
      <Table
        caption="Ticket types"
        rows={rows}
        rowKey={(t) => t.id}
        columns={[
          {
            header: 'Ticket',
            wrap: true,
            cell: (t) => (
              <div>
                <p className="font-medium text-ink">{t.name}</p>
                <p className="text-xs text-dim">
                  Sales {formatDateTime(t.sale_start_at)} → {formatDateTime(t.sale_end_at)} · max {t.max_per_purchase}/order
                </p>
              </div>
            ),
          },
          { header: 'Price', align: 'right', cell: (t) => formatMoney(t.price) },
          { header: 'Sold', align: 'right', cell: (t) => `${t.quantity_sold ?? 0} / ${t.quantity_total ?? '—'}` },
          { header: 'Held', align: 'right', hideOnMobile: true, cell: (t) => t.quantity_reserved ?? 0 },
          { header: 'Left', align: 'right', cell: (t) => t.quantity_available },
          { header: 'Revenue', align: 'right', hideOnMobile: true, cell: (t) => formatMoney(byId.get(t.id)?.revenue) },
          { header: 'On sale', hideOnMobile: true, cell: (t) => (t.is_on_sale ? <Badge tone="green">On sale</Badge> : <Badge>Closed</Badge>) },
          ...(editable
            ? [
                {
                  header: 'Actions',
                  align: 'right' as const,
                  cell: (t: TicketTypeRow) => (
                    <div className="flex justify-end gap-1">
                      <Button variant="ghost" size="sm" onClick={() => setEditing(t)}>
                        Edit
                      </Button>
                      {!t.quantity_sold && (
                        <Button variant="ghost" size="sm" className="text-danger" loading={remove.isPending && remove.variables === t.id} onClick={() => remove.mutate(t.id)}>
                          Delete
                        </Button>
                      )}
                    </div>
                  ),
                },
              ]
            : []),
        ]}
      />
      {editing && <TicketTypeDialog key={editing.id} event={event} ticketType={editing} open onClose={() => setEditing(null)} />}
    </>
  )
}

function CancelEventDialog({ event, open, onClose }: { event: EventDetail; open: boolean; onClose: () => void }) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [reason, setReason] = useState('')
  const cancel = useMutation({
    mutationFn: () => eventsApi.cancel(event.id, reason),
    onSuccess: (result) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.bookings.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.finance.all })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      notify(`Event cancelled. ${result.refunded_bookings} paid bookings refunded.`)
      onClose()
    },
  })
  return (
    <Dialog
      open={open}
      onClose={onClose}
      title="Cancel this event?"
      icon="alert"
      tone="danger"
      description="Sales stop immediately, unpaid bookings are cancelled and every paid booking is refunded. This cannot be undone."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Keep event
          </Button>
          <Button variant="danger" loading={cancel.isPending} onClick={() => cancel.mutate()}>
            Cancel and refund
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <MutationError error={cancel.error} />
        <TextField label="Reason" hint="Optional; included in the refund email to attendees." value={reason} onChange={(e) => setReason(e.target.value)} />
      </div>
    </Dialog>
  )
}

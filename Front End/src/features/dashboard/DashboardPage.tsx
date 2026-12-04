import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import {
  dashboardApi,
  queryKeys,
  ticketsApi,
  type AdminDashboard,
  type AttendeeDashboard,
  type OrganizerDashboard,
  type PosDashboard,
  type ScannerDashboard,
  type SalesFigures,
} from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { ButtonLink } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryView } from '@/components/ui/QueryView'
import { Stat, StatGrid } from '@/components/ui/Stat'
import { Alert, EmptyState } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { formatDateTime, formatMoney } from '@/lib/format'
import { TicketCard } from '../tickets/TicketCard'

/** One route, one backend call; the response shape depends on the caller's role. */
export function DashboardPage() {
  const user = useCurrentUser()
  const query = useQuery({ queryKey: queryKeys.dashboard, queryFn: dashboardApi.get })
  const name = user.first_name || user.organizer_profile?.organization_name || user.email
  return (
    <div>
      <PageHeader title={`Hello, ${name}`} description="Here is what is happening today." />
      <QueryView query={query} loadingLabel="Loading dashboard…">
        {(data) => {
          switch (data.role) {
            case 'organizer':
              return <OrganizerView data={data} />
            case 'admin':
              return <AdminView data={data} />
            case 'attendee':
              return <AttendeeView data={data} />
            case 'pos':
              return <PosView data={data} />
            case 'scanner':
              return <ScannerView data={data} />
          }
        }}
      </QueryView>
    </div>
  )
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="mb-8">
      <h2 className="mb-3 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">{title}</h2>
      {children}
    </section>
  )
}

const salesHint = (s: SalesFigures, currency: string) => `${s.tickets} tickets · ${formatMoney(s.amount, currency)}`

function OrganizerView({ data }: { data: OrganizerDashboard }) {
  const money = (v: string) => formatMoney(v, data.currency)
  if (data.organizer_status !== 'approved') {
    return (
      <Alert tone={data.organizer_status === 'rejected' ? 'error' : 'warning'}>
        {data.organizer_status === 'rejected'
          ? 'Your organizer application was rejected. Contact the platform administrator for details.'
          : 'Your organizer account is awaiting administrator approval. You can create events once it is approved.'}
      </Alert>
    )
  }
  return (
    <>
      <Section title="Money">
        <StatGrid>
          <Stat label="Available balance" icon="wallet" value={money(data.available_balance)} emphasis hint={<Link to="/app/payouts" className="underline underline-offset-2">Request payout</Link>} />
          <Stat label="Gross ticket revenue" icon="chart" value={money(data.gross_revenue)} hint={data.refunds !== '0.00' ? `After ${money(data.refunds)} refunds` : undefined} />
          <Stat label="Platform fees" icon="building" value={money(data.platform_fees)} />
          <Stat label="Net payable income" icon="cash" value={money(data.net_income)} />
        </StatGrid>
      </Section>
      <Section title="Sales">
        <StatGrid>
          <Stat label="Total events" icon="calendar" value={data.events.total} hint={`${data.events.published} published · ${data.events.draft} draft`} />
          <Stat label="Tickets sold" icon="ticket" value={data.tickets_sold} hint={`${data.tickets_checked_in} checked in`} />
          <Stat label="Online sales" icon="ticket" value={money(data.online_sales.amount)} hint={salesHint(data.online_sales, data.currency)} />
          <Stat label="Point-of-sale sales" icon="cash" value={money(data.pos_sales.amount)} hint={salesHint(data.pos_sales, data.currency)} />
        </StatGrid>
      </Section>
      <Section title="Payouts">
        <StatGrid>
          <Stat label="Pending requests" icon="clock" value={data.payouts.pending.count} hint={money(data.payouts.pending.amount)} />
          <Stat label="Approved payouts" icon="check-circle" value={data.payouts.approved.count} hint={money(data.payouts.approved.amount)} />
          <Stat label="Rejected" icon="x-circle" value={data.payouts.rejected.count} hint={money(data.payouts.rejected.amount)} />
          <Stat label="Withdrawn" icon="arrow-left" value={data.payouts.cancelled.count} hint={money(data.payouts.cancelled.amount)} />
        </StatGrid>
      </Section>
      <div className="flex flex-wrap gap-2">
        <ButtonLink to="/app/events/new">
          <Icon name="plus" className="size-4" /> New event
        </ButtonLink>
        <ButtonLink to="/app/finance" variant="secondary">
          Financial report
        </ButtonLink>
      </div>
    </>
  )
}

function AdminView({ data }: { data: AdminDashboard }) {
  const money = (v: string) => formatMoney(v, data.currency)
  return (
    <>
      {data.organizers.pending > 0 && (
        <Alert tone="warning" className="mb-6">
          {data.organizers.pending} organizer application{data.organizers.pending > 1 ? 's' : ''} waiting for review.{' '}
          <Link to="/app/admin/organizers" className="font-medium underline underline-offset-2">
            Review now
          </Link>
        </Alert>
      )}
      <Section title="Platform">
        <StatGrid>
          <Stat label="Total ticket revenue" icon="chart" value={money(data.total_revenue)} emphasis hint={data.total_refunds !== '0.00' ? `After ${money(data.total_refunds)} refunds` : undefined} />
          <Stat label="Platform fees earned" icon="building" value={money(data.total_platform_fees)} />
          <Stat label="Paid out to organizers" icon="wallet" value={money(data.total_paid_out)} />
          <Stat label="Tickets sold" icon="ticket" value={data.tickets_sold} />
        </StatGrid>
      </Section>
      <Section title="Sales channels">
        <StatGrid className="lg:grid-cols-2">
          <Stat label="Online sales" icon="ticket" value={money(data.online_sales.amount)} hint={salesHint(data.online_sales, data.currency)} />
          <Stat label="Point-of-sale sales" icon="cash" value={money(data.pos_sales.amount)} hint={salesHint(data.pos_sales, data.currency)} />
        </StatGrid>
      </Section>
      <Section title="Accounts and payouts">
        <StatGrid>
          <Stat label="Organizers" icon="users" value={data.organizers.total} hint={`${data.organizers.approved} approved · ${data.organizers.pending} pending`} />
          <Stat label="Events" icon="calendar" value={data.events.total} hint={`${data.events.published} published · ${data.events.cancelled} cancelled`} />
          <Stat label="Pending payout requests" icon="clock" value={data.payouts.pending.count} hint={<Link to="/app/admin/payouts" className="underline underline-offset-2">{money(data.payouts.pending.amount)}</Link>} />
          <Stat label="Approved / rejected payouts" icon="check-circle" value={`${data.payouts.approved.count} / ${data.payouts.rejected.count}`} hint={`${money(data.payouts.approved.amount)} approved`} />
        </StatGrid>
      </Section>
    </>
  )
}

function AttendeeView({ data }: { data: AttendeeDashboard }) {
  const tickets = useQuery({ queryKey: queryKeys.tickets.list({ status: 'valid', page_size: 4 }), queryFn: () => ticketsApi.list({ status: 'valid', page_size: 4 }) })
  return (
    <>
      <Section title="Overview">
        <StatGrid>
          <Stat label="Upcoming events" icon="calendar" value={data.upcoming_events} emphasis />
          <Stat label="Tickets" icon="ticket" value={data.tickets} />
          <Stat label="Confirmed bookings" icon="receipt" value={data.bookings.confirmed ?? 0} hint={data.bookings.pending ? `${data.bookings.pending} awaiting payment` : undefined} />
          <Stat label="Total spent" icon="wallet" value={formatMoney(data.total_spent, data.currency)} />
        </StatGrid>
      </Section>
      <Card>
        <CardHeader title="Your tickets" actions={<ButtonLink to="/app/tickets" variant="ghost" size="sm">View all</ButtonLink>} />
        <QueryView query={tickets}>
          {(page) =>
            page.results.length === 0 ? (
              <EmptyState icon="ticket" title="No valid tickets" message="Find something to go to." action={<ButtonLink to="/">Browse events</ButtonLink>} />
            ) : (
              <div className="grid gap-3 p-5 sm:grid-cols-2">
                {page.results.map((ticket) => (
                  <TicketCard key={ticket.id} ticket={ticket} />
                ))}
              </div>
            )
          }
        </QueryView>
      </Card>
    </>
  )
}

function PosView({ data }: { data: PosDashboard }) {
  const money = (v: string) => formatMoney(v, data.currency)
  return (
    <>
      <StatGrid className="mb-6">
        <Stat label="Sold today" icon="cash" value={money(data.sales_today.amount)} emphasis hint={`${data.sales_today.tickets} tickets · ${data.sales_today.bookings} sales`} />
        <Stat label="All-time sales" icon="chart" value={money(data.sales_total.amount)} hint={`${data.sales_total.tickets} tickets`} />
        <Stat label="Assigned events" icon="calendar" value={data.assigned_events} />
      </StatGrid>
      <div className="flex flex-wrap gap-2">
        <ButtonLink to="/app/pos/sell" size="lg">
          <Icon name="cash" /> Sell tickets
        </ButtonLink>
        <ButtonLink to="/app/pos/sales" variant="secondary" size="lg">
          Sales history
        </ButtonLink>
      </div>
    </>
  )
}

function ScannerView({ data }: { data: ScannerDashboard }) {
  return (
    <>
      <StatGrid className="mb-6">
        <Stat label="Checked in today" icon="scan" value={data.check_ins_today} emphasis />
        <Stat label="Total check-ins" icon="check-circle" value={data.check_ins_total} />
        <Stat label="Assigned events" icon="calendar" value={data.assigned_events} />
      </StatGrid>
      <div className="mb-6">
        <ButtonLink to="/app/scan" size="lg">
          <Icon name="scan" /> Start scanning
        </ButtonLink>
      </div>
      <Card>
        <CardHeader title="Attendance by event" />
        {data.event_attendance.length === 0 ? (
          <EmptyState icon="calendar" title="No events assigned" />
        ) : (
          <Table
            caption="Attendance by event"
            rows={data.event_attendance}
            rowKey={(e) => e.id}
            columns={[
              { header: 'Event', cell: (e) => <span className="font-medium text-slate-900">{e.title}</span> },
              { header: 'Starts', hideOnMobile: true, cell: (e) => formatDateTime(e.start_at) },
              { header: 'Checked in', align: 'right', cell: (e) => e.checked_in },
            ]}
          />
        )}
      </Card>
    </>
  )
}

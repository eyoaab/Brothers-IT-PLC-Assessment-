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
  type Role,
  type SalesFigures,
} from '@/api'
import { ROLE_LABELS } from '@/auth/roles'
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

/** The main next step for each role, shown in the page header. */
function DashboardActions({ role }: { role: Role }) {
  switch (role) {
    case 'organizer':
      return (
        <>
          <ButtonLink to="/app/finance" variant="secondary">
            Financial report
          </ButtonLink>
          <ButtonLink to="/app/events/new">
            <Icon name="plus" className="size-4" /> New event
          </ButtonLink>
        </>
      )
    case 'admin':
      return <ButtonLink to="/app/admin/payouts" variant="secondary">Review payouts</ButtonLink>
    case 'attendee':
      return <ButtonLink to="/">Browse events</ButtonLink>
    case 'pos':
      return (
        <>
          <ButtonLink to="/app/pos/sales" variant="secondary">Sales history</ButtonLink>
          <ButtonLink to="/app/pos/sell">
            <Icon name="cash" className="size-4" /> Sell tickets
          </ButtonLink>
        </>
      )
    case 'scanner':
      return (
        <ButtonLink to="/app/scan">
          <Icon name="scan" className="size-4" /> Scan tickets
        </ButtonLink>
      )
  }
}

/** One route, one backend call; the response shape depends on the caller's role. */
export function DashboardPage() {
  const user = useCurrentUser()
  const query = useQuery({ queryKey: queryKeys.dashboard, queryFn: dashboardApi.get })
  const name = user.first_name || user.organizer_profile?.organization_name || user.email
  return (
    <div>
      <PageHeader eyebrow={`${ROLE_LABELS[user.role]} dashboard`} title={`Hello, ${name}`} description="Here is what is happening today." actions={<DashboardActions role={user.role} />} />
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
    <section className="mb-10">
      <h2 className="mb-3 text-sm font-semibold text-ink">{title}</h2>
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
          <Stat label="Available balance" value={money(data.available_balance)} emphasis hint={<Link to="/app/payouts" className="link">Request payout</Link>} />
          <Stat label="Gross ticket revenue" value={money(data.gross_revenue)} hint={data.refunds !== '0.00' ? `After ${money(data.refunds)} refunds` : undefined} />
          <Stat label="Platform fees" value={money(data.platform_fees)} />
          <Stat label="Net payable income" value={money(data.net_income)} />
        </StatGrid>
      </Section>
      <Section title="Sales">
        <StatGrid>
          <Stat label="Total events" value={data.events.total} hint={`${data.events.published} published · ${data.events.draft} draft`} />
          <Stat label="Tickets sold" value={data.tickets_sold} hint={`${data.tickets_checked_in} checked in`} />
          <Stat label="Online sales" value={money(data.online_sales.amount)} hint={salesHint(data.online_sales, data.currency)} />
          <Stat label="Point-of-sale sales" value={money(data.pos_sales.amount)} hint={salesHint(data.pos_sales, data.currency)} />
        </StatGrid>
      </Section>
      <Section title="Payouts">
        <StatGrid>
          <Stat label="Pending requests" value={data.payouts.pending.count} hint={money(data.payouts.pending.amount)} />
          <Stat label="Approved payouts" value={data.payouts.approved.count} hint={money(data.payouts.approved.amount)} />
          <Stat label="Rejected" value={data.payouts.rejected.count} hint={money(data.payouts.rejected.amount)} />
          <Stat label="Withdrawn" value={data.payouts.cancelled.count} hint={money(data.payouts.cancelled.amount)} />
        </StatGrid>
      </Section>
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
          <Link to="/app/admin/organizers" className="link">
            Review now
          </Link>
        </Alert>
      )}
      <Section title="Platform">
        <StatGrid>
          <Stat label="Total ticket revenue" value={money(data.total_revenue)} emphasis hint={data.total_refunds !== '0.00' ? `After ${money(data.total_refunds)} refunds` : undefined} />
          <Stat label="Platform fees earned" value={money(data.total_platform_fees)} />
          <Stat label="Paid out to organizers" value={money(data.total_paid_out)} />
          <Stat label="Tickets sold" value={data.tickets_sold} />
        </StatGrid>
      </Section>
      <Section title="Sales channels">
        <StatGrid className="lg:grid-cols-2">
          <Stat label="Online sales" value={money(data.online_sales.amount)} hint={salesHint(data.online_sales, data.currency)} />
          <Stat label="Point-of-sale sales" value={money(data.pos_sales.amount)} hint={salesHint(data.pos_sales, data.currency)} />
        </StatGrid>
      </Section>
      <Section title="Accounts and payouts">
        <StatGrid>
          <Stat label="Organizers" value={data.organizers.total} hint={`${data.organizers.approved} approved · ${data.organizers.pending} pending`} />
          <Stat label="Events" value={data.events.total} hint={`${data.events.published} published · ${data.events.cancelled} cancelled`} />
          <Stat label="Pending payout requests" value={data.payouts.pending.count} hint={<Link to="/app/admin/payouts" className="link">{money(data.payouts.pending.amount)}</Link>} />
          <Stat label="Approved / rejected payouts" value={`${data.payouts.approved.count} / ${data.payouts.rejected.count}`} hint={`${money(data.payouts.approved.amount)} approved`} />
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
          <Stat label="Upcoming events" value={data.upcoming_events} emphasis />
          <Stat label="Tickets" value={data.tickets} />
          <Stat label="Confirmed bookings" value={data.bookings.confirmed ?? 0} hint={data.bookings.pending ? `${data.bookings.pending} awaiting payment` : undefined} />
          <Stat label="Total spent" value={formatMoney(data.total_spent, data.currency)} />
        </StatGrid>
      </Section>
      <Card>
        <CardHeader title="Your tickets" actions={<ButtonLink to="/app/tickets" variant="ghost" size="sm">View all</ButtonLink>} />
        <QueryView query={tickets}>
          {(page) =>
            page.results.length === 0 ? (
              <EmptyState title="No valid tickets" message="Find something to go to." action={<ButtonLink to="/">Browse events</ButtonLink>} />
            ) : (
              <div className="divide-y divide-line">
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
        <Stat label="Sold today" value={money(data.sales_today.amount)} emphasis hint={`${data.sales_today.tickets} tickets · ${data.sales_today.bookings} sales`} />
        <Stat label="All-time sales" value={money(data.sales_total.amount)} hint={`${data.sales_total.tickets} tickets`} />
        <Stat label="Assigned events" value={data.assigned_events} />
      </StatGrid>
    </>
  )
}

function ScannerView({ data }: { data: ScannerDashboard }) {
  return (
    <>
      <StatGrid className="mb-6">
        <Stat label="Checked in today" value={data.check_ins_today} emphasis />
        <Stat label="Total check-ins" value={data.check_ins_total} />
        <Stat label="Assigned events" value={data.assigned_events} />
      </StatGrid>
      <Card>
        <CardHeader title="Attendance by event" />
        {data.event_attendance.length === 0 ? (
          <EmptyState title="No events assigned" />
        ) : (
          <Table
            caption="Attendance by event"
            rows={data.event_attendance}
            rowKey={(e) => e.id}
            columns={[
              { header: 'Event', cell: (e) => <span className="font-medium text-ink">{e.title}</span> },
              { header: 'Starts', hideOnMobile: true, cell: (e) => formatDateTime(e.start_at) },
              { header: 'Checked in', align: 'right', cell: (e) => e.checked_in },
            ]}
          />
        )}
      </Card>
    </>
  )
}

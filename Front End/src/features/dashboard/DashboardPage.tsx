import { useQuery } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import {
  dashboardApi,
  queryKeys,
  staffEventsApi,
  ticketsApi,
  type AdminDashboard,
  type AttendeeDashboard,
  type OrganizerDashboard,
  type PosDashboard,
  type Role,
  type ScannerDashboard,
} from '@/api'
import { ROLE_LABELS } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useAuth'
import { ButtonLink } from '@/components/ui/Button'
import { Card, CardHeader } from '@/components/ui/Card'
import { AreaChart } from '@/components/ui/charts'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Banner, Panel, PanelHeader, SeeAll } from '@/components/ui/Panel'
import { QueryView } from '@/components/ui/QueryView'
import { Stat, StatGrid } from '@/components/ui/Stat'
import { Alert, EmptyState } from '@/components/ui/States'
import { formatMoney } from '@/lib/format'
import { TicketCard } from '../tickets/TicketCard'
import { bookingCount, bookingTrend, channelTrend, salesTotals } from './trend'
import { FiguresPanel, RecentBookings, RecentCheckIns, SalesOverview, Schedule, UpcomingEvents } from './widgets'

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
      <PageHeader eyebrow={`${ROLE_LABELS[user.role]} dashboard`} title={`Hello, ${name}`} actions={<DashboardActions role={user.role} />} />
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

/** Top band: main panel and tiles on the left, a figures panel on the right. */
function Overview({ main, tiles, side }: { main: ReactNode; tiles: ReactNode; side: ReactNode }) {
  return (
    <div className="grid gap-4 xl:grid-cols-3">
      <div className="min-w-0 space-y-4 xl:col-span-2">
        {main}
        {tiles}
      </div>
      <div className="min-w-0">{side}</div>
    </div>
  )
}

/** Lower band: a wide list on the left, a narrow column on the right. */
function Lower({ wide, narrow }: { wide: ReactNode; narrow: ReactNode }) {
  return (
    <div className="mt-6 grid gap-4 xl:grid-cols-3">
      <div className="min-w-0 xl:col-span-2">{wide}</div>
      <div className="min-w-0 space-y-4">{narrow}</div>
    </div>
  )
}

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
  const { pending, approved, rejected } = data.payouts
  return (
    <>
      <Overview
        main={<SalesOverview trend={data.sales_trend} currency={data.currency} />}
        tiles={
          <StatGrid className="xl:grid-cols-2">
            <Stat icon="calendar" label="Events" value={data.events.total} hint={`${data.events.published} published · ${data.events.draft} draft`} action={{ to: '/app/events/new', label: 'New event' }} />
            <Stat icon="ticket" label="Tickets sold" value={data.tickets_sold} hint={`${data.tickets_checked_in} checked in`} action={{ to: '/app/sales', label: 'View sales', icon: 'arrow-right' }} />
            <Stat icon="wallet" label="Available balance" value={money(data.available_balance)} emphasis hint="Ready to pay out" action={{ to: '/app/payouts', label: 'Request payout' }} />
            <Stat icon="chart" label="Net payable income" value={money(data.net_income)} hint={`After ${money(data.platform_fees)} fees`} action={{ to: '/app/finance', label: 'Financial report', icon: 'arrow-right' }} />
          </StatGrid>
        }
        side={
          <FiguresPanel
            className="h-full"
            icon="wallet"
            title="Revenue"
            subtitle="All time, net of refunds"
            seeAll="/app/finance"
            rows={[
              { label: 'Gross ticket revenue', color: 'var(--dot-good)', value: money(data.gross_revenue), trend: salesTotals(data.sales_trend) },
              { label: 'Online sales', color: 'var(--chart-1)', value: money(data.online_sales.amount), trend: channelTrend(data.sales_trend, 'online') },
              { label: 'Point-of-sale sales', color: 'var(--chart-2)', value: money(data.pos_sales.amount), trend: channelTrend(data.sales_trend, 'pos') },
              { label: 'Bookings, last 12 weeks', color: 'var(--chart-3)', value: bookingCount(data.sales_trend), trend: bookingTrend(data.sales_trend) },
            ]}
            details={[
              ['Platform fees', money(data.platform_fees)],
              ['Refunds', money(data.refunds)],
              ['Pending payout requests', `${pending.count} · ${money(pending.amount)}`],
              ['Approved payouts', `${approved.count} · ${money(approved.amount)}`],
              ['Rejected payouts', `${rejected.count} · ${money(rejected.amount)}`],
            ]}
          />
        }
      />
      <Lower
        wide={<RecentBookings source="bookings" status="confirmed" title="Recent sales" seeAll="/app/sales" />}
        narrow={
          <>
            {pending.count > 0 ? (
              <Banner
                title={`${pending.count} payout request${pending.count > 1 ? 's' : ''} pending`}
                message={`${money(pending.amount)} is waiting for administrator review.`}
                action={{ to: '/app/payouts', label: 'View' }}
              />
            ) : (
              <Banner title="Your balance is ready" message={`${money(data.available_balance)} can be paid out.`} action={{ to: '/app/payouts', label: 'Request payout' }} />
            )}
            <UpcomingEvents mine linkTo={(id) => `/app/events/${id}`} />
          </>
        }
      />
    </>
  )
}

function AdminView({ data }: { data: AdminDashboard }) {
  const money = (v: string) => formatMoney(v, data.currency)
  const { pending, approved, rejected } = data.payouts
  return (
    <>
      <Overview
        main={<SalesOverview trend={data.sales_trend} currency={data.currency} />}
        tiles={
          <StatGrid className="xl:grid-cols-2">
            <Stat icon="building" label="Organizers" value={data.organizers.total} hint={`${data.organizers.approved} approved · ${data.organizers.pending} pending`} action={{ to: '/app/admin/organizers', label: 'Review organizers', icon: 'arrow-right' }} />
            <Stat icon="calendar" label="Events" value={data.events.total} hint={`${data.events.published} published · ${data.events.cancelled} cancelled`} action={{ to: '/app/events', label: 'All events', icon: 'arrow-right' }} />
            <Stat icon="ticket" label="Tickets sold" value={data.tickets_sold} hint={`${data.attendees} attendees`} action={{ to: '/app/sales', label: 'View sales', icon: 'arrow-right' }} />
            <Stat icon="chart" label="Platform fees earned" value={money(data.total_platform_fees)} emphasis hint={`${money(data.total_paid_out)} paid out`} action={{ to: '/app/admin/finance', label: 'Platform finance', icon: 'arrow-right' }} />
          </StatGrid>
        }
        side={
          <FiguresPanel
            className="h-full"
            icon="wallet"
            title="Ticket revenue"
            subtitle="All organizers, net of refunds"
            seeAll="/app/admin/finance"
            rows={[
              { label: 'Total ticket revenue', color: 'var(--dot-good)', value: money(data.total_revenue), trend: salesTotals(data.sales_trend) },
              { label: 'Online sales', color: 'var(--chart-1)', value: money(data.online_sales.amount), trend: channelTrend(data.sales_trend, 'online') },
              { label: 'Point-of-sale sales', color: 'var(--chart-2)', value: money(data.pos_sales.amount), trend: channelTrend(data.sales_trend, 'pos') },
              { label: 'Bookings, last 12 weeks', color: 'var(--chart-3)', value: bookingCount(data.sales_trend), trend: bookingTrend(data.sales_trend) },
            ]}
            details={[
              ['Refunds', money(data.total_refunds)],
              ['Pending payout requests', `${pending.count} · ${money(pending.amount)}`],
              ['Approved payouts', `${approved.count} · ${money(approved.amount)}`],
              ['Rejected payouts', `${rejected.count} · ${money(rejected.amount)}`],
            ]}
          />
        }
      />
      <Lower
        wide={<RecentBookings source="bookings" status="confirmed" title="Recent sales" seeAll="/app/sales" />}
        narrow={
          <>
            {data.organizers.pending > 0 ? (
              <Banner
                title={`${data.organizers.pending} organizer application${data.organizers.pending > 1 ? 's' : ''} to review`}
                message="Approved organizers can create events and sell tickets."
                action={{ to: '/app/admin/organizers', label: 'Review now' }}
              />
            ) : pending.count > 0 ? (
              <Banner title={`${pending.count} payout request${pending.count > 1 ? 's' : ''} to review`} message={`${money(pending.amount)} requested.`} action={{ to: '/app/admin/payouts', label: 'Review now' }} />
            ) : null}
            <UpcomingEvents linkTo={(id) => `/app/events/${id}`} />
          </>
        }
      />
    </>
  )
}

function AttendeeView({ data }: { data: AttendeeDashboard }) {
  const tickets = useQuery({ queryKey: queryKeys.tickets.list({ status: 'valid', page_size: 4 }), queryFn: () => ticketsApi.list({ status: 'valid', page_size: 4 }) })
  return (
    <>
      <StatGrid>
        <Stat icon="calendar" label="Upcoming events" value={data.upcoming_events} emphasis action={{ to: '/', label: 'Browse events' }} />
        <Stat icon="ticket" label="Tickets" value={data.tickets} action={{ to: '/app/tickets', label: 'My tickets', icon: 'arrow-right' }} />
        <Stat icon="receipt" label="Confirmed bookings" value={data.bookings.confirmed ?? 0} hint={data.bookings.pending ? `${data.bookings.pending} awaiting payment` : undefined} action={{ to: '/app/bookings', label: 'My bookings', icon: 'arrow-right' }} />
        <Stat icon="wallet" label="Total spent" value={formatMoney(data.total_spent, data.currency)} />
      </StatGrid>
      <Lower
        wide={
          <Card>
            <CardHeader icon="ticket" title="Your tickets" actions={<SeeAll to="/app/tickets" />} />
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
        }
        narrow={
          <>
            <Banner title="Find your next event" message="Concerts, conferences, workshops and sports in Addis Ababa." action={{ to: '/', label: 'Browse' }} />
            <UpcomingEvents linkTo={(id) => `/events/${id}`} />
          </>
        }
      />
    </>
  )
}

function PosView({ data }: { data: PosDashboard }) {
  const money = (v: string) => formatMoney(v, data.currency)
  const events = useQuery({ queryKey: queryKeys.pos.events, queryFn: staffEventsApi.pos })
  return (
    <>
      <Overview
        main={<SalesOverview trend={data.sales_trend} currency={data.currency} channels={['pos']} />}
        tiles={
          <StatGrid columns={3}>
            <Stat icon="cash" label="Sold today" value={money(data.sales_today.amount)} emphasis hint={`${data.sales_today.tickets} tickets · ${data.sales_today.bookings} sales`} action={{ to: '/app/pos/sell', label: 'Sell tickets' }} />
            <Stat icon="receipt" label="All-time sales" value={money(data.sales_total.amount)} hint={`${data.sales_total.tickets} tickets`} action={{ to: '/app/pos/sales', label: 'Sales history', icon: 'arrow-right' }} />
            <Stat icon="calendar" label="Assigned events" value={data.assigned_events} />
          </StatGrid>
        }
        side={
          <QueryView query={events}>
            {(page) => (
              <Schedule
                title="Your events"
                empty="No events assigned"
                items={page.results.map((event) => ({ id: event.id, title: event.title, start_at: event.start_at, detail: event.venue, to: '/app/pos/sell' }))}
              />
            )}
          </QueryView>
        }
      />
      <div className="mt-6">
        <RecentBookings source="pos" title="Your recent sales" seeAll="/app/pos/sales" />
      </div>
    </>
  )
}

function ScannerView({ data }: { data: ScannerDashboard }) {
  const dayLabel = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short' })
  const colors = ['var(--dot-good)', 'var(--chart-2)', 'var(--dot-warn)', 'var(--chart-1)']
  return (
    <>
      <Overview
        main={
          <Panel>
            <PanelHeader icon="chart" title="Check-ins" subtitle="Tickets you admitted per day, last 14 days" />
            <AreaChart
              className="mt-6"
              title="Check-ins per day"
              labels={data.check_in_trend.map((day) => dayLabel.format(new Date(`${day.date}T00:00:00`)))}
              series={[{ label: 'Check-ins', color: 'var(--chart-1)', values: data.check_in_trend.map((day) => day.check_ins) }]}
            />
          </Panel>
        }
        tiles={
          <StatGrid columns={3}>
            <Stat icon="check" label="Checked in today" value={data.check_ins_today} emphasis action={{ to: '/app/scan', label: 'Scan tickets', icon: 'scan' }} />
            <Stat icon="users" label="Total check-ins" value={data.check_ins_total} action={{ to: '/app/check-ins', label: 'Check-in history', icon: 'arrow-right' }} />
            <Stat icon="calendar" label="Assigned events" value={data.assigned_events} />
          </StatGrid>
        }
        side={
          <FiguresPanel
            className="h-full"
            icon="users"
            title="Attendance"
            subtitle="Checked in per assigned event"
            seeAll="/app/check-ins"
            rows={data.event_attendance.slice(0, 4).map((event, i) => ({ label: event.title, color: colors[i % colors.length]!, value: event.checked_in }))}
          />
        }
      />
      <Lower
        wide={<RecentCheckIns />}
        narrow={
          <Schedule
            title="Assigned events"
            empty="No events assigned"
            items={[...data.event_attendance]
              .sort((a, b) => a.start_at.localeCompare(b.start_at))
              .map((event) => ({ id: event.id, title: event.title, start_at: event.start_at, detail: `${event.checked_in} checked in`, to: '/app/scan' }))}
          />
        }
      />
    </>
  )
}

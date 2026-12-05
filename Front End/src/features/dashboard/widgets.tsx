import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { bookingsApi, eventsApi, posApi, queryKeys, ticketsApi, type Booking, type SalesTrendPoint } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { Card, CardHeader } from '@/components/ui/Card'
import { AreaChart, Sparkline } from '@/components/ui/charts'
import { Icon, type IconGlyph } from '@/components/ui/Icon'
import { LegendValue, Panel, PanelHeader, SeeAll } from '@/components/ui/Panel'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { cn } from '@/lib/cn'
import { centsToDecimal, formatDate, formatDateTime, formatMoney, formatTime } from '@/lib/format'
import { plot, sumMoney, trendLabels } from './trend'

/*
 * Building blocks of the role dashboards: navy panels with charts and figure
 * rows on top, white activity lists and schedules underneath. Every figure
 * comes from the API; charts only draw it.
 */

export function SalesOverview({
  trend,
  currency,
  channels = ['online', 'pos'],
}: {
  trend: SalesTrendPoint[]
  currency: string
  channels?: Array<'online' | 'pos'>
}) {
  const money = (value: string) => formatMoney(value, currency)
  const series = {
    online: { label: 'Online', color: 'var(--chart-1)', amounts: trend.map((w) => w.online) },
    pos: { label: 'Point of sale', color: 'var(--chart-2)', amounts: trend.map((w) => w.pos) },
  }
  const shown = channels.map((channel) => series[channel])
  return (
    <Panel>
      <PanelHeader
        icon="chart"
        title="Sales overview"
        subtitle="Confirmed sales per week, last 12 weeks"
        actions={
          <div className="flex flex-wrap gap-x-6 gap-y-2">
            {shown.map((item) => (
              <LegendValue key={item.label} color={item.color} label={item.label} value={money(sumMoney(item.amounts))} />
            ))}
            <LegendValue color="var(--chart-3)" label="Bookings" value={trend.reduce((total, week) => total + week.bookings, 0)} />
          </div>
        }
      />
      <AreaChart
        className="mt-6"
        title="Confirmed sales per week"
        labels={trendLabels(trend)}
        series={shown.map((item) => ({ label: item.label, color: item.color, values: plot(item.amounts) }))}
        formatValue={(value) => money(centsToDecimal(Math.round(value * 100)))}
      />
    </Panel>
  )
}

export interface FigureRow {
  label: string
  color: string
  value: ReactNode
  trend?: number[]
}

/** Navy panel with a few headline figures, each with its own trend line, plus small key–value lines below. */
export function FiguresPanel({
  icon,
  title,
  subtitle,
  seeAll,
  rows,
  details = [],
  className,
}: {
  icon: IconGlyph
  title: string
  subtitle?: string
  seeAll?: string
  rows: FigureRow[]
  details?: Array<[string, ReactNode]>
  className?: string
}) {
  return (
    <Panel className={cn('flex flex-col', className)}>
      <PanelHeader icon={icon} title={title} subtitle={subtitle} actions={seeAll && <SeeAll to={seeAll} onPanel />} />
      <div className="mt-4 divide-y divide-panel-line">
        {rows.map((row) => (
          <div key={row.label} className="grid grid-cols-[minmax(0,1fr)_minmax(0,1.2fr)] items-end gap-4 py-3.5">
            <div className="min-w-0">
              <p className="flex items-center gap-2 text-xs text-panel-fg/85">
                <span className="size-2 shrink-0 rounded-full" style={{ backgroundColor: row.color }} aria-hidden="true" />
                {row.label}
              </p>
              <p className="mt-1.5 truncate text-lg font-bold tracking-tight tabular-nums">{row.value}</p>
            </div>
            {row.trend && <Sparkline values={row.trend} color={row.color} />}
          </div>
        ))}
      </div>
      {details.length > 0 && (
        <dl className="mt-auto space-y-2 border-t border-panel-line pt-4 text-sm">
          {details.map(([label, value]) => (
            <div key={label} className="flex justify-between gap-4">
              <dt className="text-panel-dim">{label}</dt>
              <dd className="text-right font-medium tabular-nums">{value}</dd>
            </div>
          ))}
        </dl>
      )}
    </Panel>
  )
}

function initials(name: string) {
  return (
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join('') || '?'
  )
}

function SearchBox({ value, onChange, label }: { value: string; onChange: (value: string) => void; label: string }) {
  return (
    <label className="relative hidden sm:block">
      <span className="sr-only">{label}</span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={label}
        className="h-9 w-56 rounded-lg border border-transparent bg-surface-2 pr-9 pl-3 text-sm text-ink placeholder:text-dim focus:border-line-strong focus:outline-none"
      />
      <Icon name="search" className="pointer-events-none absolute top-1/2 right-3 size-4 -translate-y-1/2 text-dim" />
    </label>
  )
}

/** Latest bookings (or this desk's sales) with a search box, newest first. */
export function RecentBookings({
  source,
  title,
  seeAll,
  status,
  className,
}: {
  source: 'bookings' | 'pos'
  title: string
  seeAll: string
  /** Only bookings in this state, e.g. `confirmed` for a sales feed. */
  status?: string
  className?: string
}) {
  const [search, setSearch] = useState('')
  const term = useDebouncedValue(search.trim())
  const filters = { search: term || undefined, status, ordering: '-created_at', page_size: 6 }
  const query = useQuery({
    queryKey: source === 'pos' ? queryKeys.pos.sales(filters) : queryKeys.bookings.list(filters),
    queryFn: () => (source === 'pos' ? posApi.sales(filters) : bookingsApi.list(filters)),
    placeholderData: keepPreviousData,
  })
  return (
    <Card className={className}>
      <CardHeader
        icon="receipt"
        title={title}
        actions={
          <>
            <SearchBox value={search} onChange={setSearch} label="Search name or reference" />
            <SeeAll to={seeAll} />
          </>
        }
      />
      <div className="px-3 pb-3">
        <QueryView query={query}>
          {(page) =>
            page.results.length === 0 ? (
              <EmptyState title={term ? 'No matching bookings' : 'No bookings yet'} />
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {page.results.map((booking) => (
                  <BookingRow key={booking.id} booking={booking} />
                ))}
              </ul>
            )
          }
        </QueryView>
      </div>
    </Card>
  )
}

function BookingRow({ booking }: { booking: Booking }) {
  const name = booking.customer_name || booking.customer_email || 'Walk-in customer'
  const online = booking.channel === 'online'
  return (
    <li>
      <Link to={`/app/bookings/${booking.id}`} className="flex items-center gap-3 px-3 py-3 transition-colors hover:bg-surface-2 sm:gap-4 sm:px-4">
        <span
          className={cn(
            'flex size-10 shrink-0 items-center justify-center rounded-full border-2 bg-panel text-xs font-semibold text-panel-fg',
            online ? 'border-chart-1' : 'border-chart-2',
          )}
          aria-hidden="true"
        >
          {initials(name)}
        </span>
        <span className="min-w-0 flex-1">
          <span className="flex flex-wrap items-center gap-x-2 text-sm font-medium text-ink">
            <span className="truncate">{name}</span>
            <StatusBadge status={booking.status} />
          </span>
          <span className="block truncate text-sm text-ink/80">
            {booking.ticket_count} ticket{booking.ticket_count === 1 ? '' : 's'} · {booking.event.title}
          </span>
          <span className="block text-xs text-dim">{formatDateTime(booking.created_at)}</span>
        </span>
        <span className="hidden shrink-0 text-right sm:block">
          <span className="flex items-center justify-end gap-1.5 text-xs text-dim">
            <Icon name={online ? 'ticket' : 'cash'} className="size-3.5" />
            {online ? 'Online' : 'Point of sale'}
          </span>
          <span className="mt-1 block text-sm font-semibold text-ink tabular-nums">{formatMoney(booking.total_amount)}</span>
        </span>
      </Link>
    </li>
  )
}

/** Latest check-ins recorded by the signed-in scanner (or the organizer's gates). */
export function RecentCheckIns({ className }: { className?: string }) {
  const filters = { ordering: '-checked_in_at', page_size: 6 }
  const query = useQuery({ queryKey: queryKeys.checkIns(filters), queryFn: () => ticketsApi.checkIns(filters) })
  return (
    <Card className={className}>
      <CardHeader icon="check" title="Recent check-ins" actions={<SeeAll to="/app/check-ins" />} />
      <div className="px-3 pb-3">
        <QueryView query={query}>
          {(page) =>
            page.results.length === 0 ? (
              <EmptyState title="No check-ins yet" message="Admitted tickets appear here." />
            ) : (
              <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
                {page.results.map((entry) => (
                  <li key={entry.id} className="flex items-center gap-3 px-4 py-3">
                    <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-success-soft text-success" aria-hidden="true">
                      <Icon name="check" className="size-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-sm font-medium text-ink">{entry.holder_name || entry.ticket_number}</span>
                      <span className="block truncate text-sm text-dim">
                        {entry.ticket_type} · {entry.event_title}
                      </span>
                    </span>
                    <span className="shrink-0 text-xs text-dim">{formatDateTime(entry.checked_in_at)}</span>
                  </li>
                ))}
              </ul>
            )
          }
        </QueryView>
      </div>
    </Card>
  )
}

export interface ScheduleItem {
  id: number
  title: string
  start_at: string
  detail: ReactNode
  to?: string
}

/** Time column + title rows, like a day planner. */
export function Schedule({ title, items, seeAll, empty }: { title: string; items: ScheduleItem[]; seeAll?: string; empty: string }) {
  return (
    <Card>
      <CardHeader icon="calendar" title={title} actions={seeAll && <SeeAll to={seeAll} />} />
      <div className="px-3 pb-3">
        {items.length === 0 ? (
          <EmptyState title={empty} />
        ) : (
          <ul className="divide-y divide-line overflow-hidden rounded-xl border border-line">
            {items.map((item) => {
              const body = (
                <>
                  <span className="w-16 shrink-0 text-sm leading-tight font-semibold text-ink">
                    {formatDate(item.start_at).replace(/,? \d{4}$/, '')}
                    <span className="block text-xs font-normal text-dim">{formatTime(item.start_at)}</span>
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-ink">{item.title}</span>
                    <span className="block truncate text-xs text-dim">{item.detail}</span>
                  </span>
                </>
              )
              return (
                <li key={item.id}>
                  {item.to ? (
                    <Link to={item.to} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-surface-2">
                      {body}
                    </Link>
                  ) : (
                    <div className="flex items-center gap-3 px-4 py-3">{body}</div>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </div>
    </Card>
  )
}

const todayIso = () => {
  const now = new Date()
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`
}

/** Next published events: the organizer's own (`mine`) or the whole platform's. */
export function UpcomingEvents({ mine, linkTo }: { mine?: boolean; linkTo: (id: number) => string }) {
  const [today] = useState(todayIso)
  const filters = { mine: mine || undefined, status: 'published', date_from: today, ordering: 'start_at', page_size: 5 }
  const query = useQuery({ queryKey: queryKeys.events.list(filters), queryFn: () => eventsApi.list(filters) })
  return (
    <QueryView query={query}>
      {(page) => (
        <Schedule
          title="Upcoming events"
          seeAll={mine ? '/app/events' : '/'}
          empty="No upcoming events"
          items={page.results.map((event) => ({ id: event.id, title: event.title, start_at: event.start_at, detail: event.venue, to: linkTo(event.id) }))}
        />
      )}
    </QueryView>
  )
}

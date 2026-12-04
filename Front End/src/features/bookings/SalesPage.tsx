import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { useEffect, useState } from 'react'
import { bookingsApi, eventsApi, queryKeys, reportsApi } from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { Card } from '@/components/ui/Card'
import { DownloadButton } from '@/components/ui/DownloadButton'
import { Input, Select } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useListParams } from '@/hooks/useListParams'
import { BookingsTable } from './BookingsTable'
import { BOOKING_STATUSES } from './statuses'

const KEYS = ['search', 'status', 'channel', 'event'] as const

/** Online and point-of-sale sales for an organizer's events (admins: every organizer). */
export function SalesPage() {
  const user = useCurrentUser()
  const { values, page, setFilter, setPage } = useListParams(KEYS)
  const [search, setSearch] = useState(values.search)
  const debounced = useDebouncedValue(search)
  useEffect(() => {
    if (debounced !== values.search) setFilter('search', debounced)
  }, [debounced, values.search, setFilter])

  const filters = { search: values.search, status: values.status, channel: values.channel, event: values.event ? Number(values.event) : undefined, page }
  const query = useQuery({ queryKey: queryKeys.bookings.list(filters), queryFn: () => bookingsApi.list(filters), placeholderData: keepPreviousData })
  const events = useQuery({
    queryKey: queryKeys.events.list({ mine: true, options: true }),
    queryFn: () => eventsApi.options({ mine: user.role === 'organizer' ? true : undefined, ordering: '-start_at' }),
  })
  const exportFilters = { status: values.status, channel: values.channel, event: values.event }

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader
        title="Sales"
        description={user.role === 'admin' ? 'Every online and point-of-sale booking on the platform.' : 'Online and point-of-sale bookings for your events.'}
        actions={<DownloadButton label="Export CSV" onDownload={() => reportsApi.sales(exportFilters)} />}
      />
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_14rem_10rem_10rem]">
        <div className="relative sm:col-span-2 lg:col-span-1">
          <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 size-4.5 text-dim" />
          <Input type="search" aria-label="Search bookings" placeholder="Reference, customer name or email" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
        </div>
        <Select aria-label="Event" value={values.event} onChange={(e) => setFilter('event', e.target.value)}>
          <option value="">All events</option>
          {events.data?.results.map((event) => (
            <option key={event.id} value={event.id}>
              {event.title}
            </option>
          ))}
        </Select>
        <Select aria-label="Channel" value={values.channel} onChange={(e) => setFilter('channel', e.target.value)}>
          <option value="">All channels</option>
          <option value="online">Online</option>
          <option value="pos">Point of sale</option>
        </Select>
        <Select aria-label="Status" value={values.status} onChange={(e) => setFilter('status', e.target.value)}>
          <option value="">All statuses</option>
          {BOOKING_STATUSES.map((s) => (
            <option key={s} value={s}>
              {s[0]?.toUpperCase() + s.slice(1)}
            </option>
          ))}
        </Select>
      </div>
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="receipt" title="No sales match" message="Sales appear here as soon as tickets are booked online or at a point of sale." />
            ) : (
              <>
                <BookingsTable bookings={data.results} columns={['reference', 'event', 'customer', 'channel', 'seller', 'tickets', 'total', 'status', 'date']} />
                <Pagination data={data} onPageChange={setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
    </div>
  )
}

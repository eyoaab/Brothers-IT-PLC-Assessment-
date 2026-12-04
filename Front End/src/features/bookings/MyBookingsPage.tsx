import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { bookingsApi, queryKeys } from '@/api'
import { ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { useListParams } from '@/hooks/useListParams'
import { BookingsTable } from './BookingsTable'
import { BOOKING_STATUSES } from './statuses'

export function MyBookingsPage() {
  const { values, page, setFilter, setPage } = useListParams(['status'] as const)
  const filters = { status: values.status, page }
  const query = useQuery({ queryKey: queryKeys.bookings.list(filters), queryFn: () => bookingsApi.list(filters), placeholderData: keepPreviousData })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader
        title="My bookings"
        description="Booking and payment history."
        actions={
          <Select aria-label="Status" value={values.status} onChange={(e) => setFilter('status', e.target.value)} className="w-40">
            <option value="">All statuses</option>
            {BOOKING_STATUSES.map((s) => (
              <option key={s} value={s}>
                {s[0]?.toUpperCase() + s.slice(1)}
              </option>
            ))}
          </Select>
        }
      />
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="receipt" title="No bookings yet" message="Find an event and book your first tickets." action={<ButtonLink to="/">Browse events</ButtonLink>} />
            ) : (
              <>
                <BookingsTable bookings={data.results} columns={['reference', 'event', 'tickets', 'total', 'status', 'date']} />
                <Pagination data={data} onPageChange={setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
    </div>
  )
}

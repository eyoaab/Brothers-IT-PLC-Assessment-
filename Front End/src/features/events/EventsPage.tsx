import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { eventsApi, queryKeys } from '@/api'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States'
import { useListParams } from '@/hooks/useListParams'
import { EventCard } from './EventCard'
import { EventFilters, type EventFilterKey } from './EventFilters'

const FILTERS: EventFilterKey[] = ['search', 'category', 'date_from', 'date_to', 'status']

/** Public catalogue of published events. */
export function EventsPage() {
  const { values, page, setFilter, setPage } = useListParams(FILTERS)
  const filters = { search: values.search, category: values.category, date_from: values.date_from, date_to: values.date_to, page, page_size: 12 }
  const query = useQuery({
    queryKey: queryKeys.events.list({ ...filters, public: true }),
    queryFn: () => eventsApi.list({ ...filters, status: 'published' }),
    placeholderData: keepPreviousData,
  })

  return (
    <div>
      <section className="mb-10 max-w-2xl">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">Upcoming events</h1>
        <p className="mt-3 text-slate-500">Concerts, conferences, workshops and more. Book online and get your e-ticket instantly.</p>
      </section>
      <div className="mb-8">
        <EventFilters values={values} onChange={setFilter} />
      </div>
      {query.isPending ? (
        <PageLoader label="Loading events…" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.results.length === 0 ? (
        <EmptyState icon="calendar" title="No events found" message="Try another search or clear the filters." />
      ) : (
        <>
          <div className="grid gap-x-6 gap-y-10 sm:grid-cols-2 lg:grid-cols-3">
            {query.data.results.map((event) => (
              <EventCard key={event.id} event={event} to={`/events/${event.id}`} />
            ))}
          </div>
          {query.data.total_pages > 1 && (
            <div className="mt-10 overflow-hidden rounded-lg border border-slate-200 bg-white">
              <Pagination data={query.data} onPageChange={setPage} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

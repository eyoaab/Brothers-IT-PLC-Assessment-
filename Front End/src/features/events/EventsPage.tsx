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
      <section className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight text-slate-900 sm:text-4xl">Find your next event</h1>
        <p className="mt-2 text-slate-500">Concerts, conferences, workshops and more — book in a few taps.</p>
      </section>
      <div className="mb-6">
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
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {query.data.results.map((event) => (
              <EventCard key={event.id} event={event} to={`/events/${event.id}`} />
            ))}
          </div>
          {query.data.total_pages > 1 && (
            <div className="mt-6 overflow-hidden rounded-xl border border-slate-200 bg-white">
              <Pagination data={query.data} onPageChange={setPage} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

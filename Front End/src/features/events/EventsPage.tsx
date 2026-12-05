import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { isRecoveringPage, usePageRecovery } from '@/hooks/usePageRecovery'
import { eventsApi, queryKeys } from '@/api'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States'
import { useListParams } from '@/hooks/useListParams'
import { EventCard } from './EventCard'
import { EventFilters, type EventFilterKey } from './EventFilters'

const FILTERS: EventFilterKey[] = ['search', 'category', 'date_from', 'date_to', 'status']

/** Public catalogue of published events. */
export function EventsPage() {
  const { values, page, setFilter, resetFilters, setPage } = useListParams(FILTERS)
  const filters = { search: values.search, category: values.category, date_from: values.date_from, date_to: values.date_to, page, page_size: 12 }
  const query = useQuery({
    queryKey: queryKeys.events.list({ ...filters, public: true }),
    queryFn: () => eventsApi.list({ ...filters, status: 'published' }),
    placeholderData: keepPreviousData,
  })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <section className="mb-12 max-w-3xl">
        <p className="eyebrow mb-4">Events in Addis Ababa</p>
        <h1 className="text-[40px] leading-[1.05] font-semibold tracking-[-0.04em] text-ink sm:text-[56px]">
          Find your next event.
          <span className="block text-dim">Book it in a minute.</span>
        </h1>
        <p className="mt-5 max-w-xl text-base leading-7 text-dim">
          Concerts, conferences, workshops and sport. Pay online and get an e-ticket with its own QR code, ready at the door.
        </p>
      </section>
      <div className="mb-8">
        <EventFilters values={values} onChange={setFilter} onReset={resetFilters} />
      </div>
      {query.isPending || isRecoveringPage(query.error, page) ? (
        <PageLoader label="Loading events…" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.results.length === 0 ? (
        <EmptyState icon="calendar" title="No events found" message="Try another search or clear the filters." />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3 lg:gap-6">
            {query.data.results.map((event) => (
              <EventCard key={event.id} event={event} to={`/events/${event.id}`} />
            ))}
          </div>
          {query.data.total_pages > 1 && (
            <div className="mt-12 overflow-hidden rounded-2xl border border-line bg-surface">
              <Pagination data={query.data} onPageChange={setPage} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

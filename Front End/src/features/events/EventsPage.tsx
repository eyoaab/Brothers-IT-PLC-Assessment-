import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { eventsApi, queryKeys } from '@/api'
import { Pagination } from '@/components/ui/Pagination'
import { EmptyState, ErrorState, PageLoader } from '@/components/ui/States'
import { useListParams } from '@/hooks/useListParams'
import { cn } from '@/lib/cn'
import { CATEGORIES } from './categories'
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
      <section className="relative overflow-hidden rounded-3xl bg-gradient-to-br from-brand-600 via-brand-700 to-brand-950 px-6 pt-12 pb-24 text-white sm:px-12 sm:pt-16 sm:pb-28">
        <div aria-hidden="true" className="bg-dots absolute inset-0 [mask-image:radial-gradient(ellipse_at_top_right,black,transparent_70%)]" />
        <div aria-hidden="true" className="absolute -top-20 -right-20 size-80 rounded-full bg-fuchsia-500/30 blur-3xl" />
        <div aria-hidden="true" className="absolute -bottom-32 left-1/3 size-80 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <span className="inline-flex items-center gap-2 rounded-full bg-white/10 px-3 py-1 text-xs font-medium ring-1 ring-white/20 backdrop-blur">
            <span className="size-1.5 rounded-full bg-emerald-400" />
            Tickets on sale now
          </span>
          <h1 className="mt-5 text-4xl leading-[1.1] font-extrabold tracking-tight sm:text-5xl">
            Find your next <span className="bg-gradient-to-r from-brand-200 to-fuchsia-200 bg-clip-text text-transparent">unforgettable</span> event
          </h1>
          <p className="mt-4 max-w-xl text-base text-brand-100 sm:text-lg">
            Concerts, conferences, workshops and more across Addis Ababa — book in a few taps and get your e-ticket instantly.
          </p>
        </div>
      </section>
      <div className="relative z-10 mx-3 -mt-14 rounded-2xl border border-slate-200/80 bg-white p-3 shadow-lift sm:mx-6 sm:p-4">
        <EventFilters values={values} onChange={setFilter} />
      </div>
      <div className="mt-8 mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-xl font-bold tracking-tight text-slate-900">
          {values.category ? CATEGORIES.find((c) => c.value === values.category)?.label : 'Upcoming events'}
          {query.data && <span className="ml-2 text-sm font-medium text-slate-400">{query.data.count}</span>}
        </h2>
        <div className="flex flex-wrap gap-2" aria-label="Quick categories">
          {[{ value: '', label: 'All' }, ...CATEGORIES].map((c) => (
            <button
              key={c.value || 'all'}
              type="button"
              aria-pressed={values.category === c.value}
              onClick={() => setFilter('category', c.value)}
              className={cn(
                'rounded-full px-3.5 py-1.5 text-sm font-medium transition-colors',
                values.category === c.value
                  ? 'bg-brand-600 text-white shadow-sm shadow-brand-600/25'
                  : 'bg-white text-slate-600 ring-1 ring-slate-200 hover:text-brand-700 hover:ring-brand-300',
              )}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>
      {query.isPending ? (
        <PageLoader label="Loading events…" />
      ) : query.isError ? (
        <ErrorState error={query.error} onRetry={() => void query.refetch()} />
      ) : query.data.results.length === 0 ? (
        <EmptyState icon="calendar" title="No events found" message="Try another search or clear the filters." />
      ) : (
        <>
          <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {query.data.results.map((event) => (
              <EventCard key={event.id} event={event} to={`/events/${event.id}`} />
            ))}
          </div>
          {query.data.total_pages > 1 && (
            <div className="mt-8 overflow-hidden rounded-2xl border border-slate-200/80 bg-white shadow-card">
              <Pagination data={query.data} onPageChange={setPage} />
            </div>
          )}
        </>
      )}
    </div>
  )
}

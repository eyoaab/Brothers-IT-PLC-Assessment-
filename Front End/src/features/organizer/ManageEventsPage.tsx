import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { useNavigate } from 'react-router-dom'
import { eventsApi, queryKeys } from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { StatusBadge } from '@/components/ui/Badge'
import { ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Icon, IconChip } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { useListParams } from '@/hooks/useListParams'
import { formatDateTime, formatMoney } from '@/lib/format'
import { CATEGORY_META } from '../events/categories'
import { EventFilters, type EventFilterKey } from '../events/EventFilters'

const FILTERS: EventFilterKey[] = ['search', 'category', 'date_from', 'date_to', 'status']

/** Organizers: their own events in every status. Admins: all events. */
export function ManageEventsPage() {
  const user = useCurrentUser()
  const navigate = useNavigate()
  const { values, page, setFilter, resetFilters, setPage } = useListParams(FILTERS)
  const filters = { ...values, page, mine: user.role === 'organizer' ? true : undefined, ordering: '-start_at' }
  const query = useQuery({ queryKey: queryKeys.events.list(filters), queryFn: () => eventsApi.list(filters), placeholderData: keepPreviousData })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader
        title="Events"
        description={user.role === 'admin' ? 'Every event on the platform.' : 'Create events, configure tickets and follow sales.'}
        actions={
          user.role === 'organizer' && (
            <ButtonLink to="/app/events/new">
              <Icon name="plus" className="size-4" />
              New event
            </ButtonLink>
          )
        }
      />
      <div className="mb-4">
        <EventFilters values={values} onChange={setFilter} onReset={resetFilters} showStatus />
      </div>
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState
                icon="calendar"
                title="No events"
                message={user.role === 'organizer' ? 'Create your first event, add ticket types, then publish it.' : 'No events match these filters.'}
                action={user.role === 'organizer' && <ButtonLink to="/app/events/new">New event</ButtonLink>}
              />
            ) : (
              <>
                <Table
                  caption="Events"
                  rows={data.results}
                  rowKey={(e) => e.id}
                  onRowClick={(e) => navigate(`/app/events/${e.id}`)}
                  columns={[
                    {
                      header: 'Event',
                      cell: (e) => (
                        <div className="flex min-w-0 items-center gap-3">
                          <IconChip name={CATEGORY_META[e.category].icon} />
                          <div className="min-w-0">
                            <p className="max-w-72 truncate font-medium text-ink">{e.title}</p>
                            <p className="text-xs text-dim">
                              {CATEGORY_META[e.category].label}
                              {user.role === 'admin' && ` · ${e.organizer.organization_name}`}
                            </p>
                          </div>
                        </div>
                      ),
                    },
                    { header: 'Starts', hideOnMobile: true, cell: (e) => <span className="whitespace-nowrap">{formatDateTime(e.start_at)}</span> },
                    { header: 'From', align: 'right', hideOnMobile: true, cell: (e) => (e.min_price ? formatMoney(e.min_price) : '—') },
                    { header: 'Available', align: 'right', hideOnMobile: true, cell: (e) => e.tickets_available },
                    { header: 'Status', cell: (e) => <StatusBadge status={e.status} /> },
                  ]}
                />
                <Pagination data={data} onPageChange={setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
    </div>
  )
}

import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { queryKeys, staffEventsApi, ticketsApi } from '@/api'
import { useCurrentUser } from '@/auth/useAuth'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { useListParams } from '@/hooks/useListParams'
import { formatDateTime } from '@/lib/format'

/** Attendance records (scanners: their assigned events). */
export function CheckInsPage() {
  const user = useCurrentUser()
  const { values, page, setFilter, setPage } = useListParams(['event'] as const)
  const filters = { event: values.event, page }
  const query = useQuery({ queryKey: queryKeys.checkIns(filters), queryFn: () => ticketsApi.checkIns(filters), placeholderData: keepPreviousData })
  const events = useQuery({ queryKey: queryKeys.scanner.events, queryFn: staffEventsApi.scanner, enabled: user.role === 'scanner' })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader
        title="Attendance"
        description="Every successful check-in."
        actions={
          events.data && (
            <Select aria-label="Event" value={values.event} onChange={(e) => setFilter('event', e.target.value)} className="w-56">
              <option value="">All assigned events</option>
              {events.data.results.map((e) => (
                <option key={e.id} value={e.id}>
                  {e.title}
                </option>
              ))}
            </Select>
          )
        }
      />
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="users" title="No check-ins yet" message="Admitted attendees appear here." />
            ) : (
              <>
                <Table
                  caption="Check-ins"
                  rows={data.results}
                  rowKey={(c) => c.id}
                  columns={[
                    { header: 'Time', cell: (c) => <span className="whitespace-nowrap">{formatDateTime(c.checked_in_at)}</span> },
                    { header: 'Ticket', cell: (c) => <span className="font-mono text-xs">{c.ticket_number}</span> },
                    { header: 'Holder', cell: (c) => c.holder_name || '—' },
                    { header: 'Type', hideOnMobile: true, cell: (c) => c.ticket_type },
                    { header: 'Event', hideOnMobile: true, cell: (c) => c.event_title },
                    { header: 'Scanner', hideOnMobile: true, cell: (c) => c.scanner },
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

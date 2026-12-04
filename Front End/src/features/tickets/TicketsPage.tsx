import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { queryKeys, ticketsApi } from '@/api'
import { ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Select } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { useListParams } from '@/hooks/useListParams'
import { TicketCard } from './TicketCard'

export function TicketsPage() {
  const { values, page, setFilter, setPage } = useListParams(['status'] as const)
  const filters = { status: values.status, page, page_size: 12 }
  const query = useQuery({ queryKey: queryKeys.tickets.list(filters), queryFn: () => ticketsApi.list(filters), placeholderData: keepPreviousData })

  return (
    <div>
      <PageHeader
        title="My tickets"
        description="Open a ticket to show its QR code at the entrance."
        actions={
          <Select aria-label="Status" value={values.status} onChange={(e) => setFilter('status', e.target.value)} className="w-36">
            <option value="">All tickets</option>
            <option value="valid">Valid</option>
            <option value="used">Used</option>
            <option value="cancelled">Cancelled</option>
          </Select>
        }
      />
      <QueryView query={query}>
        {(data) =>
          data.results.length === 0 ? (
            <Card>
              <EmptyState icon="ticket" title="No tickets yet" message="Tickets appear here after a successful payment." action={<ButtonLink to="/">Browse events</ButtonLink>} />
            </Card>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {data.results.map((ticket) => (
                  <TicketCard key={ticket.id} ticket={ticket} />
                ))}
              </div>
              {data.total_pages > 1 && (
                <Card className="mt-6">
                  <Pagination data={data} onPageChange={setPage} />
                </Card>
              )}
            </>
          )
        }
      </QueryView>
    </div>
  )
}

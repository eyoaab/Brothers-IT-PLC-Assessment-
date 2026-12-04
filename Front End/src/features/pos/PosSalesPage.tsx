import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { useEffect, useState } from 'react'
import { posApi, queryKeys } from '@/api'
import { ButtonLink } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Input } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { useListParams } from '@/hooks/useListParams'
import { BookingsTable } from '../bookings/BookingsTable'

export function PosSalesPage() {
  const { values, page, setFilter, setPage } = useListParams(['search'] as const)
  const [search, setSearch] = useState(values.search)
  const debounced = useDebouncedValue(search)
  useEffect(() => {
    if (debounced !== values.search) setFilter('search', debounced)
  }, [debounced, values.search, setFilter])
  const filters = { search: values.search, page }
  const query = useQuery({ queryKey: queryKeys.pos.sales(filters), queryFn: () => posApi.sales(filters), placeholderData: keepPreviousData })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader title="My sales" description="Cash sales recorded by this point-of-sale account." actions={<ButtonLink to="/app/pos/sell">New sale</ButtonLink>} />
      <div className="relative mb-4 max-w-md">
        <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 size-4.5 text-dim" />
        <Input type="search" aria-label="Search sales" placeholder="Reference or customer" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
      </div>
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="receipt" title="No sales yet" message="Sales you record appear here." />
            ) : (
              <>
                <BookingsTable bookings={data.results} columns={['reference', 'event', 'customer', 'tickets', 'total', 'status', 'date']} />
                <Pagination data={data} onPageChange={setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
    </div>
  )
}

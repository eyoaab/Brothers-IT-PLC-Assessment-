import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { organizerFinanceApi, queryKeys, reportsApi } from '@/api'
import { Card, CardHeader } from '@/components/ui/Card'
import { DownloadButton } from '@/components/ui/DownloadButton'
import { Select } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { useListParams } from '@/hooks/useListParams'
import { BalanceSummary } from './BalanceSummary'
import { TransactionsTable } from './TransactionsTable'
import { TRANSACTION_TYPES } from './transactionTypes'

export function OrganizerFinancePage() {
  const { values, page, setFilter, setPage } = useListParams(['type'] as const)
  const filters = { type: values.type, page }
  const balance = useQuery({ queryKey: queryKeys.finance.balance, queryFn: organizerFinanceApi.balance })
  const transactions = useQuery({
    queryKey: queryKeys.finance.transactions('organizer', filters),
    queryFn: () => organizerFinanceApi.transactions(filters),
    placeholderData: keepPreviousData,
  })

  usePageRecovery(transactions.error, page, setPage)
  return (
    <div>
      <PageHeader
        title="Finance"
        description="Your balance and every ledger entry behind it."
        actions={
          <>
            <DownloadButton label="Sales CSV" onDownload={() => reportsApi.sales()} />
            <DownloadButton label="Ledger CSV" onDownload={() => reportsApi.transactions({ type: values.type })} />
          </>
        }
      />
      <div className="mb-6">
        <QueryView query={balance}>{(data) => <BalanceSummary balance={data} />}</QueryView>
      </div>
      <Card>
        <CardHeader
          title="Transactions"
          description="Append-only ledger: sales, platform fees, refunds and payouts."
          actions={
            <Select aria-label="Type" value={values.type} onChange={(e) => setFilter('type', e.target.value)} className="h-8 w-40 text-xs">
              <option value="">All types</option>
              {Object.entries(TRANSACTION_TYPES).map(([value, { label }]) => (
                <option key={value} value={value}>
                  {label}
                </option>
              ))}
            </Select>
          }
        />
        <QueryView query={transactions}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="receipt" title="No transactions" message="Ledger entries appear with your first sale." />
            ) : (
              <>
                <TransactionsTable rows={data.results} />
                <Pagination data={data} onPageChange={setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
    </div>
  )
}

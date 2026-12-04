import { keepPreviousData, useQuery } from '@tanstack/react-query'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { useState } from 'react'
import { adminFinanceApi, queryKeys, reportsApi } from '@/api'
import { Card, CardHeader } from '@/components/ui/Card'
import { DownloadButton } from '@/components/ui/DownloadButton'
import { Select } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { EmptyState } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { Tabs } from '@/components/ui/Tabs'
import { formatMoney } from '@/lib/format'
import { TransactionsTable } from '../finance/TransactionsTable'
import { TRANSACTION_TYPES } from '../finance/transactionTypes'

/** Financial activity of every organizer: balances and the full ledger. */
export function AdminFinancePage() {
  const [tab, setTab] = useState<'balances' | 'ledger'>('balances')
  return (
    <div>
      <PageHeader
        title="Finance"
        description="Organizer balances and every ledger entry on the platform."
        actions={
          <>
            <DownloadButton label="Sales CSV" onDownload={() => reportsApi.sales()} />
            <DownloadButton label="Ledger CSV" onDownload={() => reportsApi.transactions()} />
          </>
        }
      />
      <Tabs
        tabs={[
          { value: 'balances', label: 'Organizer balances' },
          { value: 'ledger', label: 'Ledger' },
        ]}
        value={tab}
        onChange={setTab}
      />
      {tab === 'balances' ? <Balances /> : <Ledger />}
    </div>
  )
}

function Balances() {
  const [page, setPage] = useState(1)
  const query = useQuery({ queryKey: queryKeys.finance.balances({ page }), queryFn: () => adminFinanceApi.balances({ page }), placeholderData: keepPreviousData })
  usePageRecovery(query.error, page, setPage)
  return (
    <Card>
      <QueryView query={query}>
        {(data) =>
          data.results.length === 0 ? (
            <EmptyState icon="wallet" title="No organizers yet" />
          ) : (
            <>
              <Table
                caption="Organizer balances"
                rows={data.results}
                rowKey={(r) => r.organizer_id}
                columns={[
                  { header: 'Organizer', cell: (r) => <span className="font-medium text-ink">{r.organization_name}</span> },
                  { header: 'Gross', align: 'right', cell: (r) => formatMoney(r.gross_revenue, r.currency) },
                  { header: 'Fees', align: 'right', hideOnMobile: true, cell: (r) => formatMoney(r.platform_fees, r.currency) },
                  { header: 'Net', align: 'right', hideOnMobile: true, cell: (r) => formatMoney(r.net_income, r.currency) },
                  { header: 'Paid out', align: 'right', hideOnMobile: true, cell: (r) => formatMoney(r.paid_out, r.currency) },
                  { header: 'Pending', align: 'right', hideOnMobile: true, cell: (r) => formatMoney(r.pending_payouts, r.currency) },
                  { header: 'Available', align: 'right', cell: (r) => <span className="font-semibold">{formatMoney(r.available_balance, r.currency)}</span> },
                ]}
              />
              <Pagination data={data} onPageChange={setPage} />
            </>
          )
        }
      </QueryView>
    </Card>
  )
}

function Ledger() {
  const [page, setPage] = useState(1)
  const [type, setType] = useState('')
  const filters = { page, type }
  const query = useQuery({ queryKey: queryKeys.finance.transactions('admin', filters), queryFn: () => adminFinanceApi.transactions(filters), placeholderData: keepPreviousData })
  usePageRecovery(query.error, page, setPage)
  return (
    <Card>
      <CardHeader
        title="All transactions"
        actions={
          <Select
            aria-label="Type"
            value={type}
            onChange={(e) => {
              setType(e.target.value)
              setPage(1)
            }}
            className="h-8 w-40 text-xs"
          >
            <option value="">All types</option>
            {Object.entries(TRANSACTION_TYPES).map(([value, { label }]) => (
              <option key={value} value={value}>
                {label}
              </option>
            ))}
          </Select>
        }
      />
      <QueryView query={query}>
        {(data) =>
          data.results.length === 0 ? (
            <EmptyState icon="receipt" title="No transactions" />
          ) : (
            <>
              <TransactionsTable rows={data.results} showOrganizer />
              <Pagination data={data} onPageChange={setPage} />
            </>
          )
        }
      </QueryView>
    </Card>
  )
}

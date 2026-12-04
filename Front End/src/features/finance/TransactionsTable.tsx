import type { FinancialTransaction } from '@/api'
import { Badge } from '@/components/ui/Badge'
import { Table } from '@/components/ui/Table'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney } from '@/lib/format'
import { TRANSACTION_TYPES } from './transactionTypes'

export function TransactionsTable({ rows, showOrganizer }: { rows: FinancialTransaction[]; showOrganizer?: boolean }) {
  return (
    <Table
      caption="Ledger entries"
      rows={rows}
      rowKey={(t) => t.id}
      columns={[
        { header: 'Date', cell: (t) => <span className="whitespace-nowrap">{formatDateTime(t.created_at)}</span> },
        ...(showOrganizer ? [{ header: 'Organizer', cell: (t: FinancialTransaction) => t.organizer_name }] : []),
        { header: 'Type', cell: (t) => <Badge tone={TRANSACTION_TYPES[t.type].tone}>{TRANSACTION_TYPES[t.type].label}</Badge> },
        {
          header: 'Description',
          wrap: true,
          hideOnMobile: true,
          cell: (t) => (
            <span className="block max-w-80 truncate text-dim" title={t.description}>
              {t.description}
            </span>
          ),
        },
        {
          header: 'Amount',
          align: 'right',
          cell: (t) => (
            <span className={cn('font-medium tabular-nums', t.amount.startsWith('-') ? 'text-ink' : 'text-success')}>
              {t.amount.startsWith('-') ? '' : '+'}
              {formatMoney(t.amount)}
            </span>
          ),
        },
      ]}
    />
  )
}

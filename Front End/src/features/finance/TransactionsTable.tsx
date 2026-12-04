import type { FinancialTransaction, TransactionType } from '@/api'
import { Badge, type Tone } from '@/components/ui/Badge'
import { Table } from '@/components/ui/Table'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney } from '@/lib/format'

export const TRANSACTION_TYPES: Record<TransactionType, { label: string; tone: Tone }> = {
  ticket_sale: { label: 'Ticket sale', tone: 'green' },
  platform_fee: { label: 'Platform fee', tone: 'amber' },
  payout: { label: 'Payout', tone: 'blue' },
  refund: { label: 'Refund', tone: 'violet' },
  fee_refund: { label: 'Fee returned', tone: 'neutral' },
}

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
          hideOnMobile: true,
          cell: (t) => (
            <span className="block max-w-80 truncate text-zinc-500" title={t.description}>
              {t.description}
            </span>
          ),
        },
        {
          header: 'Amount',
          align: 'right',
          cell: (t) => (
            <span className={cn('font-medium tabular-nums', t.amount.startsWith('-') ? 'text-zinc-700' : 'text-emerald-700')}>
              {t.amount.startsWith('-') ? '' : '+'}
              {formatMoney(t.amount)}
            </span>
          ),
        },
      ]}
    />
  )
}

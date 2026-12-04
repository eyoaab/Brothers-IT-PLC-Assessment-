import type { ReactNode } from 'react'
import type { PayoutRequest } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { Table } from '@/components/ui/Table'
import { formatDateTime, formatMoney } from '@/lib/format'

export function PayoutsTable({ rows, showOrganizer, actions }: { rows: PayoutRequest[]; showOrganizer?: boolean; actions?: (payout: PayoutRequest) => ReactNode }) {
  return (
    <Table
      caption="Payout requests"
      rows={rows}
      rowKey={(p) => p.id}
      columns={[
        { header: 'Requested', cell: (p) => <span className="whitespace-nowrap">{formatDateTime(p.requested_at)}</span> },
        ...(showOrganizer ? [{ header: 'Organizer', cell: (p: PayoutRequest) => p.organizer_name }] : []),
        {
          header: 'Account',
          hideOnMobile: true,
          cell: (p) => (
            <div>
              <p className="text-zinc-900">{p.payout_account_detail.provider_name}</p>
              <p className="text-xs text-zinc-500">
                {p.payout_account_detail.account_name} · {p.payout_account_detail.account_number}
              </p>
            </div>
          ),
        },
        { header: 'Amount', align: 'right', cell: (p) => <span className="font-medium tabular-nums">{formatMoney(p.amount)}</span> },
        { header: 'Status', cell: (p) => <StatusBadge status={p.status} /> },
        {
          header: 'Notes',
          hideOnMobile: true,
          cell: (p) =>
            p.admin_notes ? (
              <span className="block max-w-56 truncate text-zinc-500" title={p.admin_notes}>
                {p.admin_notes}
              </span>
            ) : (
              <span className="text-zinc-300">—</span>
            ),
        },
        ...(actions ? [{ header: 'Actions', align: 'right' as const, cell: (p: PayoutRequest) => actions(p) }] : []),
      ]}
    />
  )
}

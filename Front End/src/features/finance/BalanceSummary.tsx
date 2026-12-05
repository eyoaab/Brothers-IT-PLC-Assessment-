import type { Balance } from '@/api'
import { Stat, StatGrid } from '@/components/ui/Stat'
import { formatMoney } from '@/lib/format'

/** Organizer money figures, all computed by the backend from the ledger. */
export function BalanceSummary({ balance }: { balance: Balance }) {
  const money = (value: string) => formatMoney(value, balance.currency)
  return (
    <div className="space-y-3 lg:space-y-4">
      <StatGrid>
        <Stat icon="wallet" label="Available balance" value={money(balance.available_balance)} hint="Ready to request as a payout" emphasis />
        <Stat icon="chart" label="Gross ticket revenue" value={money(balance.gross_revenue)} hint={balance.refunds !== '0.00' ? `After ${money(balance.refunds)} refunds` : 'Online and point of sale'} />
        <Stat icon="receipt" label="Platform fees" value={money(balance.platform_fees)} />
        <Stat icon="cash" label="Net payable income" value={money(balance.net_income)} />
      </StatGrid>
      <StatGrid columns={3}>
        <Stat tone="surface" label="Paid out" value={money(balance.paid_out)} hint="Approved payouts" />
        <Stat tone="surface" label="Pending payouts" value={money(balance.pending_payouts)} hint="Awaiting review" />
        <Stat tone="surface" label="Ledger balance" value={money(balance.ledger_balance)} hint="Net income − paid out" />
      </StatGrid>
    </div>
  )
}

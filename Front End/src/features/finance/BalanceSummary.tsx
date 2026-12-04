import type { Balance } from '@/api'
import { Stat, StatGrid } from '@/components/ui/Stat'
import { formatMoney } from '@/lib/format'

/** Organizer money figures, all computed by the backend from the ledger. */
export function BalanceSummary({ balance }: { balance: Balance }) {
  const money = (value: string) => formatMoney(value, balance.currency)
  return (
    <StatGrid>
      <Stat label="Available balance" value={money(balance.available_balance)} hint="Ready to request as a payout" emphasis />
      <Stat label="Gross ticket revenue" value={money(balance.gross_revenue)} hint={balance.refunds !== '0.00' ? `After ${money(balance.refunds)} refunds` : 'Online and point of sale'} />
      <Stat label="Platform fees" value={money(balance.platform_fees)} />
      <Stat label="Net payable income" value={money(balance.net_income)} />
      <Stat label="Paid out" value={money(balance.paid_out)} hint="Approved payouts" />
      <Stat label="Pending payouts" value={money(balance.pending_payouts)} hint="Awaiting review" />
      <Stat label="Ledger balance" value={money(balance.ledger_balance)} hint="Net income − paid out" />
    </StatGrid>
  )
}

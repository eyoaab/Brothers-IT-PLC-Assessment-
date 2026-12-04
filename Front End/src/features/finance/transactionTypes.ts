import type { TransactionType } from '@/api'
import type { Tone } from '@/components/ui/Badge'

export const TRANSACTION_TYPES: Record<TransactionType, { label: string; tone: Tone }> = {
  ticket_sale: { label: 'Ticket sale', tone: 'green' },
  platform_fee: { label: 'Platform fee', tone: 'amber' },
  payout: { label: 'Payout', tone: 'blue' },
  refund: { label: 'Refund', tone: 'violet' },
  fee_refund: { label: 'Fee returned', tone: 'neutral' },
}

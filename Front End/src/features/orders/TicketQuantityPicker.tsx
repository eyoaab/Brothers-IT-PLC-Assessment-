import type { TicketTypePublic } from '@/api'
import { Icon } from '@/components/ui/Icon'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney } from '@/lib/format'

export type Quantities = Record<number, number>

/** Highest quantity the backend would accept for one purchase (it re-checks everything). */
export function maxSelectable(ticketType: TicketTypePublic): number {
  return ticketType.is_on_sale ? Math.min(ticketType.max_per_purchase, ticketType.quantity_available) : 0
}

function availabilityLabel(ticketType: TicketTypePublic): { text: string; tone: string } {
  const now = Date.now()
  if (ticketType.quantity_available === 0) return { text: 'Sold out', tone: 'text-red-600' }
  if (new Date(ticketType.sale_start_at).getTime() > now)
    return { text: `On sale ${formatDateTime(ticketType.sale_start_at)}`, tone: 'text-zinc-500' }
  if (!ticketType.is_on_sale) return { text: 'Sales closed', tone: 'text-zinc-500' }
  if (ticketType.quantity_available <= 10) return { text: `Only ${ticketType.quantity_available} left`, tone: 'text-amber-700' }
  return { text: `${ticketType.quantity_available} available`, tone: 'text-zinc-500' }
}

interface Props {
  ticketTypes: TicketTypePublic[]
  quantities: Quantities
  onChange: (quantities: Quantities) => void
  disabled?: boolean
}

export function TicketQuantityPicker({ ticketTypes, quantities, onChange, disabled }: Props) {
  const set = (id: number, value: number) => onChange({ ...quantities, [id]: value })
  return (
    <ul className="divide-y divide-zinc-100">
      {ticketTypes.map((ticketType) => {
        const quantity = quantities[ticketType.id] ?? 0
        const max = maxSelectable(ticketType)
        const availability = availabilityLabel(ticketType)
        return (
          <li key={ticketType.id} className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className="font-medium text-zinc-900">{ticketType.name}</p>
              {ticketType.description && <p className="mt-0.5 text-sm text-zinc-500">{ticketType.description}</p>}
              <p className="mt-1 text-sm">
                <span className="font-semibold text-zinc-900">{formatMoney(ticketType.price)}</span>
                <span className={cn('ml-2', availability.tone)}>· {availability.text}</span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1 rounded-lg border border-zinc-200 p-1" role="group" aria-label={`${ticketType.name} quantity`}>
              <button
                type="button"
                aria-label={`Remove one ${ticketType.name}`}
                disabled={disabled || quantity === 0}
                onClick={() => set(ticketType.id, quantity - 1)}
                className="flex size-8 items-center justify-center rounded-md text-lg text-zinc-600 hover:bg-zinc-100 disabled:text-zinc-300 disabled:hover:bg-transparent"
              >
                −
              </button>
              <span className="w-6 text-center text-sm font-semibold tabular-nums" aria-live="polite">
                {quantity}
              </span>
              <button
                type="button"
                aria-label={`Add one ${ticketType.name}`}
                disabled={disabled || quantity >= max}
                onClick={() => set(ticketType.id, quantity + 1)}
                className="flex size-8 items-center justify-center rounded-md text-zinc-600 hover:bg-zinc-100 disabled:text-zinc-300 disabled:hover:bg-transparent"
              >
                <Icon name="plus" className="size-4" />
              </button>
            </div>
          </li>
        )
      })}
    </ul>
  )
}

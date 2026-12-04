import type { TicketTypePublic } from '@/api'
import { Icon } from '@/components/ui/Icon'
import { cn } from '@/lib/cn'
import { formatDateTime, formatMoney } from '@/lib/format'
import { maxSelectable, type Quantities } from './order'

function availabilityLabel(ticketType: TicketTypePublic): { text: string; tone: string } {
  const now = Date.now()
  if (ticketType.quantity_available === 0) return { text: 'Sold out', tone: 'text-red-600' }
  if (new Date(ticketType.sale_start_at).getTime() > now)
    return { text: `On sale ${formatDateTime(ticketType.sale_start_at)}`, tone: 'text-slate-500' }
  if (!ticketType.is_on_sale) return { text: 'Sales closed', tone: 'text-slate-500' }
  if (ticketType.quantity_available <= 10) return { text: `Only ${ticketType.quantity_available} left`, tone: 'text-amber-700' }
  return { text: `${ticketType.quantity_available} available`, tone: 'text-slate-500' }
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
    <ul className="divide-y divide-slate-100">
      {ticketTypes.map((ticketType) => {
        const quantity = quantities[ticketType.id] ?? 0
        const max = maxSelectable(ticketType)
        const availability = availabilityLabel(ticketType)
        return (
          <li key={ticketType.id} className="flex items-center justify-between gap-4 py-4">
            <div className="min-w-0">
              <p className="font-medium text-slate-900">{ticketType.name}</p>
              {ticketType.description && <p className="mt-0.5 text-sm text-slate-500">{ticketType.description}</p>}
              <p className="mt-1 text-sm">
                <span className="font-bold text-brand-700">{formatMoney(ticketType.price)}</span>
                <span className={cn('ml-2', availability.tone)}>· {availability.text}</span>
              </p>
            </div>
            <div className="flex shrink-0 items-center gap-1 rounded-xl border border-slate-200 bg-white p-1 shadow-sm" role="group" aria-label={`${ticketType.name} quantity`}>
              <button
                type="button"
                aria-label={`Remove one ${ticketType.name}`}
                disabled={disabled || quantity === 0}
                onClick={() => set(ticketType.id, quantity - 1)}
                className="flex size-8 items-center justify-center rounded-md text-lg text-slate-600 hover:bg-slate-100 disabled:text-slate-300 disabled:hover:bg-transparent"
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
                className="flex size-8 items-center justify-center rounded-lg bg-brand-600 text-white shadow-sm shadow-brand-600/25 transition-colors hover:bg-brand-700 disabled:bg-slate-100 disabled:text-slate-300 disabled:shadow-none"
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

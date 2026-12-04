import type { OrderLine, TicketTypePublic } from '@/api'
import { centsToDecimal, toCents } from '@/lib/format'

/** Selected quantity per ticket type id. */
export type Quantities = Record<number, number>

/** Highest quantity the backend would accept for one purchase (it re-checks everything). */
export function maxSelectable(ticketType: TicketTypePublic): number {
  return ticketType.is_on_sale ? Math.min(ticketType.max_per_purchase, ticketType.quantity_available) : 0
}

export function toOrderLines(quantities: Quantities): OrderLine[] {
  return Object.entries(quantities)
    .filter(([, quantity]) => quantity > 0)
    .map(([ticketType, quantity]) => ({ ticket_type: Number(ticketType), quantity }))
}

/**
 * Preview of the order total for display only, computed in integer cents.
 * The server recomputes the real total from stored prices; the client never
 * sends an amount.
 */
export function estimateTotal(ticketTypes: TicketTypePublic[], quantities: Quantities): { tickets: number; total: string } {
  let cents = 0
  let tickets = 0
  for (const ticketType of ticketTypes) {
    const quantity = quantities[ticketType.id] ?? 0
    cents += toCents(ticketType.price) * quantity
    tickets += quantity
  }
  return { tickets, total: centsToDecimal(cents) }
}

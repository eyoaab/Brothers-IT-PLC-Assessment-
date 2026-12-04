import type { OrderLine, TicketTypePublic } from '@/api'
import { centsToDecimal, toCents } from '@/lib/format'
import type { Quantities } from './TicketQuantityPicker'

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

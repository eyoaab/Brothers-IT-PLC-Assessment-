import { request, requestAll, type Query } from '../client'
import type {
  Event,
  EventCancellationResult,
  EventDetail,
  EventStatistics,
  Page,
  TicketTypeInput,
  TicketTypeManage,
  TicketTypePublic,
} from '../types'

export interface EventFilters extends Query {
  search?: string
  category?: string
  status?: string
  date_from?: string
  date_to?: string
  mine?: boolean
  ordering?: string
  page?: number
  page_size?: number
}

/** Ticket types come back with internal counters when the caller manages the event. */
export type TicketTypeRow = TicketTypePublic & Partial<Pick<TicketTypeManage, 'quantity_total' | 'quantity_sold' | 'quantity_reserved'>>

export const eventsApi = {
  list: (filters: EventFilters = {}) => request<Page<Event>>('events/', { query: filters }),
  /** All matching events, for pickers and filter dropdowns. */
  options: (filters: Omit<EventFilters, 'page' | 'page_size'> = {}) => requestAll<Event>('events/', filters),
  get: (id: number) => request<EventDetail>(`events/${id}/`),
  create: (data: FormData) => request<EventDetail>('events/', { method: 'POST', body: data }),
  update: (id: number, data: FormData) => request<EventDetail>(`events/${id}/`, { method: 'PATCH', body: data }),
  publish: (id: number) => request<EventDetail>(`events/${id}/publish/`, { method: 'POST' }),
  cancel: (id: number, reason: string) =>
    request<EventCancellationResult>(`events/${id}/cancel/`, { method: 'POST', body: { reason } }),
  stats: (id: number) => request<EventStatistics>(`events/${id}/stats/`),

  ticketTypes: (eventId: number) =>
    requestAll<TicketTypeRow>(`events/${eventId}/ticket-types/`),
  createTicketType: (eventId: number, data: TicketTypeInput) =>
    request<TicketTypeManage>(`events/${eventId}/ticket-types/`, { method: 'POST', body: data }),
  updateTicketType: (eventId: number, id: number, data: Partial<TicketTypeInput>) =>
    request<TicketTypeManage>(`events/${eventId}/ticket-types/${id}/`, { method: 'PATCH', body: data }),
  deleteTicketType: (eventId: number, id: number) =>
    request<void>(`events/${eventId}/ticket-types/${id}/`, { method: 'DELETE' }),
}

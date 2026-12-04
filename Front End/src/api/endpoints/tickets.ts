import { download, request, type Query } from '../client'
import type { AssignedEvent, AssignedEventWithTicketTypes, CheckIn, Page, Ticket, TicketDetail, TicketValidationResult } from '../types'

export const ticketsApi = {
  list: (filters: Query = {}) => request<Page<Ticket>>('tickets/', { query: filters }),
  get: (id: number) => request<TicketDetail>(`tickets/${id}/`),
  download: (id: number, number: string) => download(`tickets/${id}/download/`, `${number}.pdf`),
  validate: (code: string) =>
    request<TicketValidationResult>('tickets/validate/', { method: 'POST', body: { code } }),
  checkIns: (filters: Query = {}) => request<Page<CheckIn>>('check-ins/', { query: filters }),
}

export const staffEventsApi = {
  pos: () => request<Page<AssignedEventWithTicketTypes>>('pos/events/', { query: { page_size: 100 } }),
  scanner: () => request<Page<AssignedEvent>>('scanner/events/', { query: { page_size: 100 } }),
}

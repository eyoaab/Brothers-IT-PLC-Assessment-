import { download, request, type Query } from '../client'
import type { Booking, BookingDetail, OrderLine, Page, Payment, PosSaleInput } from '../types'

export interface BookingFilters extends Query {
  search?: string
  status?: string
  channel?: string
  event?: number
  page?: number
}

export const bookingsApi = {
  list: (filters: BookingFilters = {}) => request<Page<Booking>>('bookings/', { query: filters }),
  get: (id: number) => request<BookingDetail>(`bookings/${id}/`),
  create: (event: number, items: OrderLine[]) =>
    request<BookingDetail>('bookings/', { method: 'POST', body: { event, items } }),
  cancel: (id: number) => request<BookingDetail>(`bookings/${id}/cancel/`, { method: 'POST' }),
  refund: (id: number, reason: string) =>
    request<BookingDetail>(`bookings/${id}/refund/`, { method: 'POST', body: { reason } }),
  startPayment: (id: number) => request<Payment>(`bookings/${id}/payments/`, { method: 'POST' }),
  simulatePayment: (paymentId: number, outcome: 'success' | 'failure') =>
    request<Payment>(`payments/${paymentId}/simulate/`, { method: 'POST', body: { outcome } }),
  payments: (page = 1) => request<Page<Payment>>('payments/', { query: { page } }),
  downloadTickets: (id: number, reference: string) =>
    download(`bookings/${id}/tickets/download/`, `tickets-${reference}.pdf`),
}

export const posApi = {
  sales: (filters: BookingFilters = {}) => request<Page<Booking>>('pos/sales/', { query: filters }),
  sell: (data: PosSaleInput) => request<BookingDetail>('pos/sales/', { method: 'POST', body: data }),
}

import { request, type Query } from '../client'
import type { AdminOrganizer, Page, User } from '../types'

export const adminApi = {
  organizers: (filters: Query = {}) => request<Page<AdminOrganizer>>('admin/organizers/', { query: filters }),
  approveOrganizer: (id: number, notes: string) =>
    request<AdminOrganizer>(`admin/organizers/${id}/approve/`, { method: 'POST', body: { notes } }),
  rejectOrganizer: (id: number, notes: string) =>
    request<AdminOrganizer>(`admin/organizers/${id}/reject/`, { method: 'POST', body: { notes } }),
  users: (filters: Query = {}) => request<Page<User>>('admin/users/', { query: filters }),
  setUserActive: (id: number, is_active: boolean) =>
    request<User>(`admin/users/${id}/`, { method: 'PATCH', body: { is_active } }),
}

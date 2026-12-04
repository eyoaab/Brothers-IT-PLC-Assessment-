import { request } from '../client'
import type { AttendeeRegistration, LoginResponse, OrganizerProfile, OrganizerRegistration, TokenPair, User } from '../types'

export const authApi = {
  login: (email: string, password: string) =>
    request<LoginResponse>('auth/login/', { method: 'POST', body: { email, password }, auth: false }),
  logout: (refresh: string) => request<void>('auth/logout/', { method: 'POST', body: { refresh } }),
  register: (data: AttendeeRegistration) =>
    request<User>('auth/register/', { method: 'POST', body: data, auth: false }),
  registerOrganizer: (data: OrganizerRegistration) =>
    request<User>('auth/register/organizer/', { method: 'POST', body: data, auth: false }),
  me: () => request<User>('auth/me/'),
  updateMe: (data: Pick<User, 'first_name' | 'last_name' | 'phone_number'>) =>
    request<User>('auth/me/', { method: 'PATCH', body: data }),
  changePassword: (current_password: string, new_password: string) =>
    request<TokenPair>('auth/change-password/', { method: 'POST', body: { current_password, new_password } }),
  organizerProfile: () => request<OrganizerProfile>('organizer/profile/'),
  updateOrganizerProfile: (data: Partial<Pick<OrganizerProfile, 'organization_name' | 'description' | 'contact_phone' | 'website'>>) =>
    request<OrganizerProfile>('organizer/profile/', { method: 'PATCH', body: data }),
}

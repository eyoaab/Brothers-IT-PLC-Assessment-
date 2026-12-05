import { Suspense, type ReactNode } from 'react'
import { Route, Routes } from 'react-router-dom'
import type { Role } from '@/api'
import { RequireAuth } from '@/auth/RequireAuth'
import { SCREEN_ROLES } from '@/auth/access'
import { AppLayout } from '@/components/layout/AppLayout'
import { AuthLayout, PublicLayout } from '@/components/layout/PublicLayout'
import { PageLoader } from '@/components/ui/States'
import { lazyNamed } from './lazy'
import { NotFoundPage } from './NotFoundPage'

// Public screens load eagerly (first paint); the signed-in area is split per screen.
import { LoginPage } from '@/features/auth/LoginPage'
import { OrganizerRegisterPage, RegisterPage } from '@/features/auth/RegisterPage'
import { EventDetailPage } from '@/features/events/EventDetailPage'
import { EventsPage } from '@/features/events/EventsPage'
import { ApprovalGate } from '@/features/organizer/ApprovalGate'

const DashboardPage = lazyNamed(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage')
const ProfilePage = lazyNamed(() => import('@/features/profile/ProfilePage'), 'ProfilePage')
const MyBookingsPage = lazyNamed(() => import('@/features/bookings/MyBookingsPage'), 'MyBookingsPage')
const BookingDetailPage = lazyNamed(() => import('@/features/bookings/BookingDetailPage'), 'BookingDetailPage')
const SalesPage = lazyNamed(() => import('@/features/bookings/SalesPage'), 'SalesPage')
const TicketsPage = lazyNamed(() => import('@/features/tickets/TicketsPage'), 'TicketsPage')
const TicketDetailPage = lazyNamed(() => import('@/features/tickets/TicketDetailPage'), 'TicketDetailPage')
const ManageEventsPage = lazyNamed(() => import('@/features/organizer/ManageEventsPage'), 'ManageEventsPage')
const ManageEventPage = lazyNamed(() => import('@/features/organizer/ManageEventPage'), 'ManageEventPage')
const EventFormPage = lazyNamed(() => import('@/features/organizer/EventFormPage'), 'EventFormPage')
const StaffPage = lazyNamed(() => import('@/features/organizer/StaffPage'), 'StaffPage')
const OrganizerFinancePage = lazyNamed(() => import('@/features/finance/OrganizerFinancePage'), 'OrganizerFinancePage')
const PayoutsPage = lazyNamed(() => import('@/features/finance/PayoutsPage'), 'PayoutsPage')
const OrganizersPage = lazyNamed(() => import('@/features/admin/OrganizersPage'), 'OrganizersPage')
const UsersPage = lazyNamed(() => import('@/features/admin/UsersPage'), 'UsersPage')
const AdminPayoutsPage = lazyNamed(() => import('@/features/admin/AdminPayoutsPage'), 'AdminPayoutsPage')
const AdminFinancePage = lazyNamed(() => import('@/features/admin/AdminFinancePage'), 'AdminFinancePage')
const SettingsPage = lazyNamed(() => import('@/features/admin/SettingsPage'), 'SettingsPage')
const PosSellPage = lazyNamed(() => import('@/features/pos/PosSellPage'), 'PosSellPage')
const PosSalesPage = lazyNamed(() => import('@/features/pos/PosSalesPage'), 'PosSalesPage')
const ScanPage = lazyNamed(() => import('@/features/scanner/ScanPage'), 'ScanPage')
const CheckInsPage = lazyNamed(() => import('@/features/scanner/CheckInsPage'), 'CheckInsPage')

/** Route guard + lazy-loading boundary for one screen. */
function Screen({ roles, approved, children }: { roles: readonly Role[]; approved?: boolean; children: ReactNode }) {
  const content = approved ? <ApprovalGate>{children}</ApprovalGate> : children
  return (
    <RequireAuth roles={roles}>
      <Suspense fallback={<PageLoader />}>{content}</Suspense>
    </RequireAuth>
  )
}


export function AppRoutes() {
  return (
    <Routes>
      <Route element={<PublicLayout />}>
        <Route index element={<EventsPage />} />
        <Route path="events/:id" element={<EventDetailPage />} />
      </Route>
      <Route element={<AuthLayout />}>
        <Route path="login" element={<LoginPage />} />
        <Route path="register" element={<RegisterPage />} />
        <Route path="register/organizer" element={<OrganizerRegisterPage />} />
      </Route>

      <Route
        path="app"
        element={
          <RequireAuth>
            <AppLayout />
          </RequireAuth>
        }
      >
        <Route index element={<Screen roles={SCREEN_ROLES['/app']}><DashboardPage /></Screen>} />
        <Route path="profile" element={<Screen roles={SCREEN_ROLES['/app/profile']}><ProfilePage /></Screen>} />

        {/* Attendee */}
        <Route path="bookings" element={<Screen roles={SCREEN_ROLES['/app/bookings']}><MyBookingsPage /></Screen>} />
        <Route path="bookings/:id" element={<Screen roles={SCREEN_ROLES['/app/bookings/:id']}><BookingDetailPage /></Screen>} />
        <Route path="tickets" element={<Screen roles={SCREEN_ROLES['/app/tickets']}><TicketsPage /></Screen>} />
        <Route path="tickets/:id" element={<Screen roles={SCREEN_ROLES['/app/tickets/:id']}><TicketDetailPage /></Screen>} />

        {/* Organizer and admin */}
        <Route path="events" element={<Screen roles={SCREEN_ROLES['/app/events']} approved><ManageEventsPage /></Screen>} />
        <Route path="events/new" element={<Screen roles={SCREEN_ROLES['/app/events/new']} approved><EventFormPage /></Screen>} />
        <Route path="events/:id" element={<Screen roles={SCREEN_ROLES['/app/events/:id']} approved><ManageEventPage /></Screen>} />
        <Route path="events/:id/edit" element={<Screen roles={SCREEN_ROLES['/app/events/:id/edit']} approved><EventFormPage /></Screen>} />
        <Route path="sales" element={<Screen roles={SCREEN_ROLES['/app/sales']} approved><SalesPage /></Screen>} />
        <Route path="staff" element={<Screen roles={SCREEN_ROLES['/app/staff']} approved><StaffPage /></Screen>} />
        <Route path="finance" element={<Screen roles={SCREEN_ROLES['/app/finance']} approved><OrganizerFinancePage /></Screen>} />
        <Route path="payouts" element={<Screen roles={SCREEN_ROLES['/app/payouts']} approved><PayoutsPage /></Screen>} />

        {/* Administrator */}
        <Route path="admin/organizers" element={<Screen roles={SCREEN_ROLES['/app/admin/organizers']}><OrganizersPage /></Screen>} />
        <Route path="admin/users" element={<Screen roles={SCREEN_ROLES['/app/admin/users']}><UsersPage /></Screen>} />
        <Route path="admin/payouts" element={<Screen roles={SCREEN_ROLES['/app/admin/payouts']}><AdminPayoutsPage /></Screen>} />
        <Route path="admin/finance" element={<Screen roles={SCREEN_ROLES['/app/admin/finance']}><AdminFinancePage /></Screen>} />
        <Route path="admin/settings" element={<Screen roles={SCREEN_ROLES['/app/admin/settings']}><SettingsPage /></Screen>} />

        {/* Point of sale */}
        <Route path="pos/sell" element={<Screen roles={SCREEN_ROLES['/app/pos/sell']}><PosSellPage /></Screen>} />
        <Route path="pos/sales" element={<Screen roles={SCREEN_ROLES['/app/pos/sales']}><PosSalesPage /></Screen>} />

        {/* Scanner */}
        <Route path="scan" element={<Screen roles={SCREEN_ROLES['/app/scan']}><ScanPage /></Screen>} />
        <Route path="check-ins" element={<Screen roles={SCREEN_ROLES['/app/check-ins']}><CheckInsPage /></Screen>} />

        <Route path="*" element={<NotFoundPage />} />
      </Route>
      <Route element={<PublicLayout />}>
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  )
}

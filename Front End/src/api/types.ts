import type { components } from './schema'

type Schemas = components['schemas']

export type Role = Schemas['RoleEnum']
export type User = Schemas['User']
export type OrganizerProfile = Schemas['OrganizerProfile']
export type OrganizerStatus = Schemas['OrganizerStatusEnum']
export type AdminOrganizer = Schemas['AdminOrganizer']
export type LoginResponse = Schemas['LoginResponse']
export type TokenPair = Schemas['TokenPair']
export type AttendeeRegistration = Schemas['AttendeeRegistrationRequest']
export type OrganizerRegistration = Schemas['OrganizerRegistrationRequest']

export type Event = Schemas['Event']
export type EventDetail = Schemas['EventDetail']
export type EventStatus = Schemas['EventStatusEnum']
export type EventCategory = Schemas['CategoryEnum']
export type EventCancellationResult = Schemas['EventCancellationResult']
export type TicketTypePublic = Schemas['TicketTypePublic']
export type TicketTypeManage = Schemas['TicketTypeManage']
export type TicketTypeInput = Schemas['TicketTypeManageRequest']

export type Booking = Schemas['Booking']
export type BookingDetail = Schemas['BookingDetail']
export type BookingStatus = Schemas['BookingStatusEnum']
export type OrderLine = Schemas['OrderLineRequest']
export type Payment = Schemas['Payment']
export type PaymentStatus = Schemas['PaymentStatusEnum']
export type PosSaleInput = Schemas['PosSaleRequest']

export type Ticket = Schemas['Ticket']
export type TicketDetail = Schemas['TicketDetail']
export type TicketStatus = Schemas['TicketStatusEnum']
export type TicketValidationResult = Schemas['TicketValidationResult']
export type CheckIn = Schemas['CheckIn']

export type PointOfSaleAccount = Schemas['PointOfSaleAccount']
export type PointOfSaleAccountInput = Schemas['PointOfSaleAccountRequest']
export type ScannerAccount = Schemas['ScannerAccount']
export type ScannerAccountInput = Schemas['ScannerAccountRequest']
export type AssignedEvent = Schemas['AssignedEvent']
export type AssignedEventWithTicketTypes = Schemas['AssignedEventWithTicketTypes']

export type Balance = Schemas['Balance']
export type OrganizerBalanceRow = Schemas['OrganizerBalanceRow']
export type FinancialTransaction = Schemas['FinancialTransaction']
export type TransactionType = Schemas['TypeEnum']
export type PayoutAccount = Schemas['PayoutAccount']
export type PayoutAccountInput = Schemas['PayoutAccountRequest']
export type PayoutRequest = Schemas['PayoutRequest']
export type PayoutStatus = Schemas['PayoutStatusEnum']
export type PlatformSettings = Schemas['PlatformSettings']

/** Envelope of every paginated list. */
export interface Page<T> {
  count: number
  total_pages: number
  page: number
  page_size: number
  next: string | null
  previous: string | null
  results: T[]
}

// --- Responses the backend builds by hand (not described field-by-field in OpenAPI) ---

export interface SalesFigures {
  bookings: number
  tickets: number
  amount: string
}

export interface PayoutFigures {
  count: number
  amount: string
}

export interface EventCounts {
  total: number
  draft: number
  published: number
  cancelled: number
}

/** One week of confirmed sales, oldest first; the server fills empty weeks with zeros. */
export interface SalesTrendPoint {
  week_start: string
  online: string
  pos: string
  bookings: number
}

export interface OrganizerDashboard {
  role: 'organizer'
  currency: string
  organizer_status: OrganizerStatus
  events: EventCounts
  tickets_sold: number
  tickets_checked_in: number
  online_sales: SalesFigures
  pos_sales: SalesFigures
  gross_revenue: string
  refunds: string
  platform_fees: string
  net_income: string
  payouts: Record<PayoutStatus, PayoutFigures>
  available_balance: string
  sales_trend: SalesTrendPoint[]
}

export interface AdminDashboard {
  role: 'admin'
  currency: string
  organizers: { total: number; approved: number; pending: number; rejected: number }
  attendees: number
  events: EventCounts
  tickets_sold: number
  online_sales: SalesFigures
  pos_sales: SalesFigures
  total_revenue: string
  total_refunds: string
  total_platform_fees: string
  total_paid_out: string
  payouts: Record<PayoutStatus, PayoutFigures>
  sales_trend: SalesTrendPoint[]
}

export interface AttendeeDashboard {
  role: 'attendee'
  currency: string
  bookings: Partial<Record<BookingStatus, number>>
  tickets: number
  upcoming_events: number
  total_spent: string
}

export interface PosDashboard {
  role: 'pos'
  currency: string
  assigned_events: number
  sales_today: SalesFigures
  sales_total: SalesFigures
  sales_trend: SalesTrendPoint[]
}

export interface ScannerDashboard {
  role: 'scanner'
  assigned_events: number
  check_ins_today: number
  check_ins_total: number
  check_in_trend: Array<{ date: string; check_ins: number }>
  event_attendance: Array<{ id: number; title: string; start_at: string; checked_in: number }>
}

export type Dashboard = OrganizerDashboard | AdminDashboard | AttendeeDashboard | PosDashboard | ScannerDashboard

export interface EventStatistics {
  event: { id: number; title: string; status: EventStatus; start_at: string }
  tickets_sold: number
  tickets_checked_in: number
  online_sales: SalesFigures
  pos_sales: SalesFigures
  gross_revenue: string
  ticket_types: Array<{
    id: number
    name: string
    price: string
    quantity_total: number
    quantity_sold: number
    quantity_reserved: number
    quantity_available: number
    revenue: string
    checked_in: number
  }>
}

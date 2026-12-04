import type {
  BookingDetail,
  EventDetail,
  Page,
  Payment,
  PayoutAccount,
  Ticket,
  TicketDetail,
  TicketTypePublic,
  User,
} from '@/api'

const future = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString()

export function page<T>(results: T[], overrides: Partial<Page<T>> = {}): Page<T> {
  return { count: results.length, total_pages: 1, page: 1, page_size: 20, next: null, previous: null, results, ...overrides }
}

export function makeUser(overrides: Partial<User> = {}): User {
  return {
    id: 1,
    email: 'hanna@example.test',
    first_name: 'Hanna',
    last_name: 'Tesfaye',
    phone_number: '',
    role: 'attendee',
    is_active: true,
    date_joined: future(-30),
    organizer_profile: null,
    ...overrides,
  }
}

export function makeTicketType(overrides: Partial<TicketTypePublic> = {}): TicketTypePublic {
  return {
    id: 11,
    event: 1,
    name: 'Regular',
    description: '',
    price: '500.00',
    max_per_purchase: 4,
    sale_start_at: future(-1),
    sale_end_at: future(10),
    quantity_available: 100,
    is_on_sale: true,
    ...overrides,
  }
}

export function makeEvent(overrides: Partial<EventDetail> = {}): EventDetail {
  return {
    id: 1,
    title: 'Ethio-Jazz Night',
    description: 'An evening of Ethio-jazz.',
    category: 'concert',
    venue: 'Fendika Cultural Center',
    start_at: future(14),
    end_at: future(14.2),
    image: null,
    status: 'published',
    organizer: { id: 3, organization_name: 'Addis Live Events' },
    min_price: '350.00',
    tickets_available: 290,
    published_at: future(-2),
    cancelled_at: null,
    created_at: future(-3),
    updated_at: future(-2),
    ticket_types: [
      makeTicketType({ id: 10, name: 'Early Bird', price: '350.00', max_per_purchase: 10, quantity_available: 2 }),
      makeTicketType({ id: 11, name: 'Regular', price: '500.00', max_per_purchase: 4 }),
      makeTicketType({ id: 12, name: 'VIP', price: '1500.00', quantity_available: 0 }),
    ],
    ...overrides,
  }
}

export function makePayment(overrides: Partial<Payment> = {}): Payment {
  return {
    id: 50,
    reference: 'PAY-TEST01',
    booking: 7,
    booking_reference: 'BK-TEST0001',
    booking_status: 'pending',
    method: 'online',
    status: 'pending',
    amount: '1350.00',
    failure_reason: '',
    refunded_at: null,
    refund_reason: '',
    processed_at: null,
    created_at: future(0),
    ...overrides,
  }
}

export function makeTicket(overrides: Partial<Ticket> = {}): Ticket {
  return {
    id: 90,
    ticket_number: 'TKT-ABC123',
    qr_code: 'secret-token-1',
    status: 'valid',
    event: { id: 1, title: 'Ethio-Jazz Night', venue: 'Fendika Cultural Center', start_at: future(14), end_at: future(14.2), status: 'published' },
    ticket_type: 'Regular',
    booking_reference: 'BK-TEST0001',
    holder_name: 'Hanna Tesfaye',
    checked_in_at: null,
    qr_image_url: '',
    created_at: future(0),
    ...overrides,
  }
}

export function makeTicketDetail(overrides: Partial<TicketDetail> = {}): TicketDetail {
  return { ...makeTicket(), qr_svg: 'data:image/svg+xml;base64,PHN2Zy8+', ...overrides }
}

export function makeBooking(overrides: Partial<BookingDetail> = {}): BookingDetail {
  return {
    id: 7,
    reference: 'BK-TEST0001',
    event: { id: 1, title: 'Ethio-Jazz Night', venue: 'Fendika Cultural Center', start_at: future(14), end_at: future(14.2), status: 'published' },
    channel: 'online',
    status: 'pending',
    customer_name: 'Hanna Tesfaye',
    customer_email: 'hanna@example.test',
    customer_phone: '',
    point_of_sale: null,
    point_of_sale_name: '',
    items: [
      { id: 1, ticket_type: 10, ticket_type_name: 'Early Bird', quantity: 1, unit_price: '350.00', subtotal: '350.00' },
      { id: 2, ticket_type: 11, ticket_type_name: 'Regular', quantity: 2, unit_price: '500.00', subtotal: '1000.00' },
    ],
    ticket_count: 3,
    total_amount: '1350.00',
    payments: [],
    expires_at: future(0.01),
    confirmed_at: null,
    cancelled_at: null,
    refunded_at: null,
    created_at: future(0),
    tickets: [],
    ...overrides,
  }
}

export function makePayoutAccount(overrides: Partial<PayoutAccount> = {}): PayoutAccount {
  return {
    id: 5,
    method: 'bank',
    provider_name: 'Commercial Bank of Ethiopia',
    account_name: 'Addis Live Events PLC',
    account_number: '1000123456789',
    is_default: true,
    is_active: true,
    created_at: future(-10),
    ...overrides,
  }
}

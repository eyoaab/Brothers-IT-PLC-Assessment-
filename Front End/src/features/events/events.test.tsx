import { screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeBooking, makeEvent, makeUser, page } from '@/test/fixtures'
import { mockApi } from '@/test/mockApi'
import { renderApp } from '@/test/renderApp'

describe('Event browsing', () => {
  it('lists published events with price and availability', async () => {
    const api = mockApi()
    api.on('GET events/', { body: page([makeEvent(), makeEvent({ id: 2, title: 'Tech Summit', min_price: '1200.00', tickets_available: 0 })]) })

    renderApp('/', { api })

    expect(await screen.findByText('Ethio-Jazz Night')).toBeInTheDocument()
    expect(screen.getByText('ETB 350.00')).toBeInTheDocument()
    expect(screen.getByText('Sold out')).toBeInTheDocument()
    expect(api.callsTo('GET events/')[0]?.query.get('status')).toBe('published')
  })

  it('searches by title and filters by category through the API', async () => {
    const api = mockApi()
    api.on('GET events/', { body: page([makeEvent()]) })
    const user = userEvent.setup()
    renderApp('/', { api })
    await screen.findByText('Ethio-Jazz Night')

    await user.type(screen.getByRole('searchbox', { name: /search events/i }), 'jazz')
    await user.selectOptions(screen.getByRole('combobox', { name: 'Category' }), 'concert')

    await waitFor(() => {
      const last = api.callsTo('GET events/').at(-1)
      expect(last?.query.get('search')).toBe('jazz')
      expect(last?.query.get('category')).toBe('concert')
    })
  })

  it('filters by a labelled start and end date and can clear them', async () => {
    const api = mockApi()
    api.on('GET events/', { body: page([makeEvent()]) })
    const user = userEvent.setup()
    renderApp('/', { api })
    await screen.findByText('Ethio-Jazz Night')

    const start = screen.getByLabelText('Start date')
    const end = screen.getByLabelText('End date')
    await user.type(start, '2026-12-10')
    await user.type(end, '2026-12-20')

    await waitFor(() => {
      const last = api.callsTo('GET events/').at(-1)
      expect(last?.query.get('date_from')).toBe('2026-12-10')
      expect(last?.query.get('date_to')).toBe('2026-12-20')
    })
    // The end date cannot be set before the start date.
    expect(end).toHaveAttribute('min', '2026-12-10')

    await user.click(screen.getByRole('button', { name: 'Clear filters' }))
    await waitFor(() => expect(api.callsTo('GET events/').at(-1)?.query.get('date_from')).toBeNull())
  })

  it('pages through results', async () => {
    const api = mockApi()
    api.on('GET events/', ({ query }) => ({
      body: page([makeEvent({ id: Number(query.get('page') ?? 1), title: `Event page ${query.get('page') ?? 1}` })], {
        count: 13,
        total_pages: 2,
        page: Number(query.get('page') ?? 1),
        page_size: 12,
      }),
    }))
    const user = userEvent.setup()
    renderApp('/', { api })
    await screen.findByText('Event page 1')

    await user.click(screen.getByRole('button', { name: 'Next page' }))

    expect(await screen.findByText('Event page 2')).toBeInTheDocument()
  })

  it('shows an error with retry when the API fails', async () => {
    const api = mockApi()
    api.on('GET events/', api.error(500, 'server_error', 'An unexpected error occurred.'))

    renderApp('/', { api })

    expect(await screen.findByRole('alert')).toHaveTextContent('An unexpected error occurred.')
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
  })
})

describe('Ticket selection', () => {
  it('limits quantities to stock and the per-purchase maximum and previews the total', async () => {
    const api = mockApi()
    api.on('GET events/1/', { body: makeEvent() })
    const user = userEvent.setup()
    renderApp('/events/1', { api, user: makeUser() })

    const addEarly = await screen.findByRole('button', { name: 'Add one Early Bird' })
    await user.click(addEarly)
    await user.click(addEarly)
    expect(addEarly).toBeDisabled() // only 2 left
    const addRegular = screen.getByRole('button', { name: 'Add one Regular' })
    for (let i = 0; i < 4; i += 1) await user.click(addRegular)
    expect(addRegular).toBeDisabled() // max 4 per purchase
    expect(screen.getByRole('button', { name: 'Add one VIP' })).toBeDisabled() // sold out

    expect(screen.getByText('6 tickets')).toBeInTheDocument()
    expect(screen.getByText('ETB 2,700.00')).toBeInTheDocument()
  })

  it('asks visitors to sign in before buying', async () => {
    const api = mockApi()
    api.on('GET events/1/', { body: makeEvent() })

    renderApp('/events/1', { api })

    expect(await screen.findByRole('link', { name: 'Sign in to buy tickets' })).toBeInTheDocument()
  })

  it('creates the booking with ticket ids and quantities only — never prices — and opens checkout', async () => {
    const api = mockApi()
    api.on('GET events/1/', { body: makeEvent() })
    api.on('POST bookings/', { status: 201, body: makeBooking() })
    api.on('GET bookings/7/', { body: makeBooking() })
    const user = userEvent.setup()
    renderApp('/events/1', { api, user: makeUser() })

    await user.click(await screen.findByRole('button', { name: 'Add one Regular' }))
    await user.click(screen.getByRole('button', { name: 'Add one Regular' }))
    await user.click(screen.getByRole('button', { name: 'Continue to checkout' }))

    expect(api.callsTo('POST bookings/')[0]?.body).toEqual({ event: 1, items: [{ ticket_type: 11, quantity: 2 }] })
    const summary = await screen.findByRole('table', { name: 'Booking items' })
    expect(within(summary).getByText('Regular')).toBeInTheDocument()
  })

  it('shows the server reason when the booking is refused', async () => {
    const api = mockApi()
    api.on('GET events/1/', { body: makeEvent() })
    api.on('POST bookings/', api.error(409, 'insufficient_inventory', 'Only 1 Regular ticket is left.'))
    const user = userEvent.setup()
    renderApp('/events/1', { api, user: makeUser() })

    await user.click(await screen.findByRole('button', { name: 'Add one Regular' }))
    await user.click(screen.getByRole('button', { name: 'Continue to checkout' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('Only 1 Regular ticket is left.')
  })
})

import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { AssignedEventWithTicketTypes } from '@/api'
import { makeBooking, makeTicket, makeTicketType, makeUser, page } from '@/test/fixtures'
import { mockApi } from '@/test/mockApi'
import { renderApp } from '@/test/renderApp'

const assigned: AssignedEventWithTicketTypes = {
  id: 1,
  title: 'Ethio-Jazz Night',
  venue: 'Fendika Cultural Center',
  start_at: new Date(Date.now() + 86_400_000).toISOString(),
  end_at: new Date(Date.now() + 90_000_000).toISOString(),
  status: 'published',
  ticket_types: [makeTicketType({ id: 11, name: 'Regular', price: '500.00' })],
}

describe('Point-of-sale sales', () => {
  const posUser = makeUser({ role: 'pos', email: 'pos@demo.test', first_name: '' })

  it('records a cash sale and shows the issued e-tickets', async () => {
    const api = mockApi()
    api.on('GET pos/events/', { body: page([assigned]) })
    api.on('POST pos/sales/', {
      status: 201,
      body: makeBooking({
        reference: 'BK-POS00001',
        channel: 'pos',
        status: 'confirmed',
        total_amount: '1500.00',
        ticket_count: 3,
        tickets: [makeTicket({ id: 1, ticket_number: 'TKT-P1' }), makeTicket({ id: 2, ticket_number: 'TKT-P2' }), makeTicket({ id: 3, ticket_number: 'TKT-P3' })],
      }),
    })
    const user = userEvent.setup()
    renderApp('/app/pos/sell', { api, user: posUser })

    const add = await screen.findByRole('button', { name: 'Add one Regular' })
    await user.click(add)
    await user.click(add)
    await user.click(add)
    expect(screen.getByText('ETB 1,500.00')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Name'), 'Selam Getachew')
    await user.click(screen.getByRole('button', { name: /Record cash sale/ }))

    expect(api.callsTo('POST pos/sales/')[0]?.body).toEqual({
      event: 1,
      items: [{ ticket_type: 11, quantity: 3 }],
      customer_name: 'Selam Getachew',
      customer_email: '',
      customer_phone: '',
    })
    expect(await screen.findByText(/Sale recorded — ETB 1,500.00 received in cash/)).toBeInTheDocument()
    expect(screen.getByText('TKT-P3')).toBeInTheDocument()
  })

  it('shows why a sale was refused', async () => {
    const api = mockApi()
    api.on('GET pos/events/', { body: page([assigned]) })
    api.on('POST pos/sales/', api.error(403, 'event_not_assigned', 'This point of sale is not assigned to the event.'))
    const user = userEvent.setup()
    renderApp('/app/pos/sell', { api, user: posUser })

    await user.click(await screen.findByRole('button', { name: 'Add one Regular' }))
    await user.click(screen.getByRole('button', { name: /Record cash sale/ }))

    expect(await screen.findByRole('alert')).toHaveTextContent('This point of sale is not assigned to the event.')
  })

  it('cannot submit an empty sale', async () => {
    const api = mockApi()
    api.on('GET pos/events/', { body: page([assigned]) })
    renderApp('/app/pos/sell', { api, user: posUser })

    expect(await screen.findByRole('button', { name: /Record cash sale/ })).toBeDisabled()
  })
})

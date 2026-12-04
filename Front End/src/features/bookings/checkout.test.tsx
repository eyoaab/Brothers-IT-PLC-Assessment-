import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { BookingDetail } from '@/api'
import { makeBooking, makePayment, makeTicket, makeUser } from '@/test/fixtures'
import { mockApi } from '@/test/mockApi'
import { renderApp } from '@/test/renderApp'

describe('Online booking and payment', () => {
  function setup(afterPayment: 'success' | 'failure') {
    const api = mockApi()
    let booking: BookingDetail = makeBooking()
    api.on('GET bookings/7/', () => ({ body: booking }))
    api.on('POST bookings/7/payments/', () => {
      booking = { ...booking, payments: [makePayment()] }
      return { status: 201, body: makePayment() }
    })
    api.on('POST payments/50/simulate/', () => {
      if (afterPayment === 'success') {
        const paid = makePayment({ status: 'succeeded' })
        booking = {
          ...booking,
          status: 'confirmed',
          payments: [paid],
          tickets: [makeTicket({ id: 1, ticket_number: 'TKT-ONE' }), makeTicket({ id: 2, ticket_number: 'TKT-TWO' })],
        }
        return { body: paid }
      }
      const failed = makePayment({ status: 'failed', failure_reason: 'Card declined (simulated).' })
      booking = { ...booking, payments: [failed] }
      return { body: failed }
    })
    return api
  }

  it('shows the server-computed total, pays, and lists the issued e-tickets', async () => {
    const api = setup('success')
    const user = userEvent.setup()
    renderApp('/app/bookings/7', { api, user: makeUser() })

    await user.click(await screen.findByRole('button', { name: 'Pay ETB 1,350.00' }))
    await user.click(await screen.findByRole('button', { name: 'Complete payment' }))

    expect(api.callsTo('POST payments/50/simulate/')[0]?.body).toEqual({ outcome: 'success' })
    expect(await screen.findByText(/Payment received/)).toBeInTheDocument()
    expect(screen.getByText('TKT-ONE')).toBeInTheDocument()
    expect(screen.getByText('TKT-TWO')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: /Download PDF/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Pay/ })).not.toBeInTheDocument()
  })

  it('keeps the booking payable after a failed payment and explains why', async () => {
    const api = setup('failure')
    const user = userEvent.setup()
    renderApp('/app/bookings/7', { api, user: makeUser() })

    await user.click(await screen.findByRole('button', { name: 'Pay ETB 1,350.00' }))
    await user.click(await screen.findByRole('button', { name: 'Fail payment' }))

    expect(await screen.findByText(/Card declined \(simulated\)/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Pay ETB 1,350.00' })).toBeInTheDocument()
  })

  it('reports a payment that was already processed', async () => {
    const api = mockApi()
    api.on('GET bookings/7/', { body: makeBooking({ payments: [makePayment()] }) })
    api.on('POST payments/50/simulate/', api.error(409, 'payment_already_processed', 'This payment was already processed.'))
    const user = userEvent.setup()
    renderApp('/app/bookings/7', { api, user: makeUser() })

    await user.click(await screen.findByRole('button', { name: 'Complete payment' }))

    expect(await screen.findByText('This payment was already processed.')).toBeInTheDocument()
  })

  it('does not show payment controls to other roles', async () => {
    const api = mockApi()
    api.on('GET bookings/7/', { body: makeBooking() })

    renderApp('/app/bookings/7', { api, user: makeUser({ role: 'organizer' }) })

    expect(await screen.findByText('BK-TEST0001')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: /Pay/ })).not.toBeInTheDocument()
  })
})

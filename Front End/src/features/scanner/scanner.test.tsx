import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeTicket, makeUser, page } from '@/test/fixtures'
import { mockApi, type MockApi } from '@/test/mockApi'
import { renderApp } from '@/test/renderApp'

const scanner = makeUser({ role: 'scanner', email: 'scanner@demo.test', first_name: '' })

async function scan(api: MockApi, code: string) {
  api.on('GET scanner/events/', { body: page([]) })
  const user = userEvent.setup()
  renderApp('/app/scan', { api, user: scanner })
  await user.type(await screen.findByRole('textbox', { name: 'Ticket code' }), code)
  await user.click(screen.getByRole('button', { name: 'Check' }))
}

describe('Ticket validation results', () => {
  it('admits a valid ticket', async () => {
    const api = mockApi()
    api.on('POST tickets/validate/', {
      body: { result: 'valid', message: 'Ticket is valid. Attendee checked in.', checked_in_at: new Date().toISOString(), ticket: makeTicket({ status: 'used' }) },
    })

    await scan(api, 'secret-token-1')

    expect(api.callsTo('POST tickets/validate/')[0]?.body).toEqual({ code: 'secret-token-1' })
    expect(await screen.findByText('Valid — admit')).toBeInTheDocument()
    expect(screen.getAllByText('TKT-ABC123').length).toBeGreaterThan(0)
    expect(screen.getByText('Hanna Tesfaye')).toBeInTheDocument()
  })

  it('refuses a ticket that was already used and says when', async () => {
    const api = mockApi()
    api.on(
      'POST tickets/validate/',
      api.error(409, 'ticket_already_used', 'This ticket has already been used.', {
        checked_in_at: '2026-12-04T18:05:00Z',
        scanner: 'Gate A Scanner',
      }),
    )

    await scan(api, 'TKT-ABC123')

    const result = await screen.findByRole('alert')
    expect(result).toHaveTextContent('Already checked in — do not admit')
    expect(result).toHaveTextContent('by Gate A Scanner')
  })

  it.each([
    ['ticket_not_found', 404, 'No ticket matches this code.', 'Ticket not found'],
    ['event_not_assigned', 403, 'This ticket is for an event you are not assigned to.', 'Wrong event'],
    ['ticket_cancelled', 409, 'This ticket has been cancelled.', 'Ticket cancelled'],
  ])('shows %s as a refusal', async (code, status, message, title) => {
    const api = mockApi()
    api.on('POST tickets/validate/', api.error(status, code, message))

    await scan(api, 'whatever')

    const result = await screen.findByRole('alert')
    expect(result).toHaveTextContent(`${title} — do not admit`)
    expect(result).toHaveTextContent(message)
  })
})

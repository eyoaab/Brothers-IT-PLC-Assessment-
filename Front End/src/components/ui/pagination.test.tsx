import { screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { PayoutRequest } from '@/api'
import { requestAll } from '@/api/client'
import { makePayoutAccount, makeUser, page } from '@/test/fixtures'
import { mockApi } from '@/test/mockApi'
import { renderApp } from '@/test/renderApp'

const admin = makeUser({ role: 'admin', first_name: 'Platform' })

const payout = (id: number): PayoutRequest => ({
  id,
  organizer: 3,
  organizer_name: `Organizer ${id}`,
  payout_account: 5,
  payout_account_detail: makePayoutAccount(),
  amount: '100.00',
  status: 'pending',
  admin_notes: '',
  reviewed_by: '',
  reviewed_at: null,
  requested_at: new Date().toISOString(),
})

describe('Pagination', () => {
  it('jumps to a numbered page and requests it from the API', async () => {
    const api = mockApi()
    api.on('GET admin/payouts/', ({ query }) => {
      const current = Number(query.get('page') ?? 1)
      return { body: page([payout(current)], { count: 100, total_pages: 5, page: current, page_size: 20 }) }
    })
    const user = userEvent.setup()
    renderApp('/app/admin/payouts', { api, user: admin })

    expect(await screen.findByText('Organizer 1')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Page 1' })).toHaveAttribute('aria-current', 'page')
    expect(screen.getByText('1–20')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Page 5' }))

    expect(await screen.findByText('Organizer 5')).toBeInTheDocument()
    expect(api.callsTo('GET admin/payouts/').at(-1)?.query.get('page')).toBe('5')
    expect(screen.getByRole('button', { name: 'Next page' })).toBeDisabled()
  })

  it('moves to the new last page when the current page no longer exists', async () => {
    const api = mockApi()
    api.on('GET admin/payouts/', ({ query }) =>
      query.get('page') === '3'
        ? api.error(404, 'invalid_page', 'This page does not exist.', { page: 3, total_pages: 2 })
        : { body: page([payout(2)], { count: 40, total_pages: 2, page: 2, page_size: 20 }) },
    )

    renderApp('/app/admin/payouts?page=3', { api, user: admin })

    expect(await screen.findByText('Organizer 2')).toBeInTheDocument()
    expect(screen.queryByText('Something went wrong')).not.toBeInTheDocument()
    expect(api.callsTo('GET admin/payouts/').at(-1)?.query.get('page')).toBe('2')
  })
})

describe('requestAll', () => {
  it('collects every page of an option list instead of stopping at the first', async () => {
    const api = mockApi()
    api.on('GET pos/events/', ({ query }) => {
      const current = Number(query.get('page'))
      return { body: page([{ id: current }], { count: 3, total_pages: 3, page: current, page_size: 100 }) }
    })

    const all = await requestAll<{ id: number }>('pos/events/')

    expect(all.results.map((e) => e.id)).toEqual([1, 2, 3])
    expect(all.count).toBe(3)
    await waitFor(() => expect(api.callsTo('GET pos/events/')).toHaveLength(3))
    expect(api.callsTo('GET pos/events/').every((call) => call.query.get('page_size') === '100')).toBe(true)
  })
})

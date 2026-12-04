import { screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import type { Balance, PayoutRequest, User } from '@/api'
import { makePayoutAccount, makeUser, page } from '@/test/fixtures'
import { mockApi } from '@/test/mockApi'
import { renderApp } from '@/test/renderApp'

const organizer: User = makeUser({
  role: 'organizer',
  organizer_profile: {
    id: 3,
    organization_name: 'Addis Live Events',
    status: 'approved',
    review_notes: '',
    reviewed_at: null,
    created_at: new Date().toISOString(),
  },
})

const balance: Balance = {
  currency: 'ETB',
  gross_revenue: '4400.00',
  refunds: '0.00',
  platform_fees: '220.00',
  net_income: '4180.00',
  paid_out: '1000.00',
  pending_payouts: '500.00',
  ledger_balance: '3180.00',
  available_balance: '2680.00',
}

const payout = (overrides: Partial<PayoutRequest> = {}): PayoutRequest => ({
  id: 9,
  organizer: 3,
  organizer_name: 'Addis Live Events',
  payout_account: 5,
  payout_account_detail: makePayoutAccount(),
  amount: '1000.00',
  status: 'pending',
  admin_notes: '',
  reviewed_by: '',
  reviewed_at: null,
  requested_at: new Date().toISOString(),
  ...overrides,
})

function setup() {
  const api = mockApi()
  api.on('GET organizer/balance/', { body: balance })
  api.on('GET organizer/payout-accounts/', { body: page([makePayoutAccount()]) })
  api.on('GET organizer/payouts/', { body: page([]) })
  return api
}

describe('Payout request submission', () => {
  it('submits the selected account and amount and refreshes the history', async () => {
    const api = setup()
    api.on('POST organizer/payouts/', () => {
      api.on('GET organizer/payouts/', { body: page([payout()]) })
      return { status: 201, body: payout() }
    })
    const user = userEvent.setup()
    renderApp('/app/payouts', { api, user: organizer })

    expect(await screen.findByText('ETB 2,680.00')).toBeInTheDocument()
    await user.type(screen.getByLabelText('Amount (ETB)'), '1000')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    expect(api.callsTo('POST organizer/payouts/')[0]?.body).toEqual({ payout_account: 5, amount: '1000' })
    expect(await screen.findByText('Payout of ETB 1,000.00 requested.')).toBeInTheDocument()
    expect(await screen.findByRole('button', { name: 'Withdraw' })).toBeInTheDocument()
  })

  it('validates the amount format before calling the API', async () => {
    const api = setup()
    const user = userEvent.setup()
    renderApp('/app/payouts', { api, user: organizer })

    await user.type(await screen.findByLabelText('Amount (ETB)'), '12.345')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    expect(await screen.findByText('Enter an amount like 1500 or 1500.50.')).toBeInTheDocument()
    expect(api.callsTo('POST organizer/payouts/')).toHaveLength(0)
  })

  it('shows the server refusal when the balance is too low', async () => {
    const api = setup()
    api.on('POST organizer/payouts/', api.error(400, 'insufficient_balance', 'The requested amount exceeds your available balance (2680.00).'))
    const user = userEvent.setup()
    renderApp('/app/payouts', { api, user: organizer })

    await user.type(await screen.findByLabelText('Amount (ETB)'), '999999')
    await user.click(screen.getByRole('button', { name: 'Submit request' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('exceeds your available balance')
  })

  it('asks for a payout account first', async () => {
    const api = setup()
    api.on('GET organizer/payout-accounts/', { body: page([]) })
    renderApp('/app/payouts', { api, user: organizer })

    expect(await screen.findByText(/Add a payout account first/)).toBeInTheDocument()
  })
})

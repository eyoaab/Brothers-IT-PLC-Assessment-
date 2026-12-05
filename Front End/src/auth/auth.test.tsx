import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { describe, expect, it } from 'vitest'
import { makeUser, page } from '@/test/fixtures'
import { mockApi } from '@/test/mockApi'
import { renderApp } from '@/test/renderApp'
import { tokens } from '@/api/tokens'

describe('Authentication', () => {
  it('signs in and lands on the role dashboard', async () => {
    const api = mockApi()
    const attendee = makeUser()
    api.on('POST auth/login/', { body: { access: 'a', refresh: 'r', user: attendee } })
    api.on('GET dashboard/', { body: { role: 'attendee', currency: 'ETB', bookings: { confirmed: 2 }, tickets: 3, upcoming_events: 1, total_spent: '1350.00' } })
    api.on('GET tickets/', { body: page([]) })
    const user = userEvent.setup()
    renderApp('/login', { api })

    await user.type(screen.getByLabelText('Email'), 'hanna@example.test')
    await user.type(screen.getByLabelText('Password'), 'Demo@12345')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('heading', { name: 'Hello, Hanna' })).toBeInTheDocument()
    expect(await screen.findByText('ETB 1,350.00')).toBeInTheDocument()
    expect(tokens.refresh).toBe('r')
  })

  it('shows the API message for wrong credentials', async () => {
    const api = mockApi()
    api.on('POST auth/login/', api.error(401, 'authentication_failed', 'No active account found with the given credentials'))
    const user = userEvent.setup()
    renderApp('/login', { api })

    await user.type(screen.getByLabelText('Email'), 'hanna@example.test')
    await user.type(screen.getByLabelText('Password'), 'wrong')
    await user.click(screen.getByRole('button', { name: 'Sign in' }))

    expect(await screen.findByRole('alert')).toHaveTextContent('No active account found')
  })

  it('redirects anonymous visitors to sign in', async () => {
    const api = mockApi()

    renderApp('/app/bookings', { api })

    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('hides screens that belong to another role', async () => {
    const api = mockApi()

    renderApp('/app/admin/payouts', { api, user: makeUser({ role: 'attendee' }) })

    expect(await screen.findByText('Not available for your account')).toBeInTheDocument()
    expect(api.callsTo('GET admin/payouts/')).toHaveLength(0)
  })

  it('asks for confirmation before signing out', async () => {
    const api = mockApi()
    api.on('GET dashboard/', { body: { role: 'scanner', assigned_events: 1, check_ins_today: 4, check_ins_total: 10, check_in_trend: [], event_attendance: [] } })
    api.on('POST auth/logout/', { body: {} })
    const user = userEvent.setup()
    renderApp('/app', { api, user: makeUser({ role: 'scanner', first_name: 'Gate' }) })

    await user.click(await screen.findByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    const dialog = screen.getByRole('dialog', { name: 'Sign out?' })
    await user.click(within(dialog).getByRole('button', { name: 'Stay signed in' }))
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
    expect(screen.getAllByRole('navigation', { name: 'Main' })[0]).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: 'Account menu' }))
    await user.click(screen.getByRole('menuitem', { name: 'Sign out' }))
    await user.click(within(screen.getByRole('dialog', { name: 'Sign out?' })).getByRole('button', { name: 'Sign out' }))
    expect(await screen.findByRole('heading', { name: 'Sign in' })).toBeInTheDocument()
  })

  it('shows only the navigation for the signed-in role', async () => {
    const api = mockApi()
    api.on('GET dashboard/', { body: { role: 'scanner', assigned_events: 1, check_ins_today: 4, check_ins_total: 10, check_in_trend: [], event_attendance: [] } })

    renderApp('/app', { api, user: makeUser({ role: 'scanner', first_name: 'Gate' }) })

    const nav = await screen.findAllByRole('navigation', { name: 'Main' })
    expect(nav[0]).toHaveTextContent('Scan tickets')
    expect(nav[0]).not.toHaveTextContent('Payouts')
    expect(nav[0]).not.toHaveTextContent('Sell tickets')
  })
})

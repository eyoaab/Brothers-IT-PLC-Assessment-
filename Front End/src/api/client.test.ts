import { describe, expect, it } from 'vitest'
import { mockApi } from '@/test/mockApi'
import { request } from './client'
import { ApiError, errorMessage } from './errors'
import { tokens } from './tokens'

describe('API client error handling', () => {
  it('turns the error envelope into an ApiError with code, message and details', async () => {
    const api = mockApi()
    api.on('POST bookings/', api.error(409, 'insufficient_inventory', 'Only 2 tickets left.', { available: 2 }))

    const error = await request('bookings/', { method: 'POST', body: {} }).catch((e: unknown) => e)

    expect(error).toBeInstanceOf(ApiError)
    expect(error).toMatchObject({ status: 409, code: 'insufficient_inventory', message: 'Only 2 tickets left.', details: { available: 2 } })
  })

  it('exposes validation messages per field, including nested ones', async () => {
    const api = mockApi()
    api.on('POST auth/register/', api.error(400, 'validation_error', 'The submitted data is invalid.', {
      email: ['A user with this email already exists.'],
      items: [{ quantity: ['Ensure this value is greater than or equal to 1.'] }],
    }))

    const error = (await request('auth/register/', { method: 'POST', body: {} }).catch((e: unknown) => e)) as ApiError

    expect(error.fieldErrors()).toEqual({
      email: 'A user with this email already exists.',
      items: 'Ensure this value is greater than or equal to 1.',
    })
    expect(errorMessage(error)).toContain('A user with this email already exists.')
  })

  it('reports an unreachable server as a network error', async () => {
    mockApi()
    globalThis.fetch = () => Promise.reject(new TypeError('Failed to fetch'))

    const error = (await request('events/').catch((e: unknown) => e)) as ApiError

    expect(error.code).toBe('network_error')
    expect(error.message).toMatch(/cannot reach the server/i)
  })

  it('handles non-JSON error pages', async () => {
    const api = mockApi()
    api.on('GET events/', () => ({ status: 502, body: undefined }))
    globalThis.fetch = async () => new Response('<html>Bad gateway</html>', { status: 502 })

    const error = (await request('events/').catch((e: unknown) => e)) as ApiError

    expect(error).toMatchObject({ status: 502, code: 'http_error' })
  })

  it('refreshes an expired access token once and retries the request', async () => {
    const api = mockApi()
    tokens.set('expired', 'refresh-1')
    let attempts = 0
    api.on('GET dashboard/', ({ headers }) => {
      attempts += 1
      return headers.get('Authorization') === 'Bearer fresh'
        ? { body: { role: 'attendee' } }
        : api.error(401, 'token_not_valid', 'Token is invalid or expired')
    })
    api.on('POST auth/refresh/', { body: { access: 'fresh', refresh: 'refresh-2' } })

    const [first, second] = await Promise.all([request('dashboard/'), request('dashboard/')])

    expect(first).toEqual({ role: 'attendee' })
    expect(second).toEqual({ role: 'attendee' })
    expect(api.callsTo('POST auth/refresh/')).toHaveLength(1) // single-use refresh tokens: never refresh twice
    expect(attempts).toBe(4)
    expect(tokens.refresh).toBe('refresh-2')
  })

  it('ends the session when the refresh token is rejected', async () => {
    const api = mockApi()
    tokens.set('expired', 'revoked')
    api.on('GET dashboard/', api.error(401, 'token_not_valid', 'Token is invalid or expired'))
    api.on('POST auth/refresh/', api.error(401, 'token_not_valid', 'Token is blacklisted'))

    const error = (await request('dashboard/').catch((e: unknown) => e)) as ApiError

    expect(error.status).toBe(401)
    expect(tokens.refresh).toBeNull()
    expect(tokens.access).toBeNull()
  })
})

import { vi } from 'vitest'
import { API_BASE_URL } from '@/api/config'

type Method = 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'

export interface RecordedCall {
  method: Method
  path: string
  query: URLSearchParams
  body: unknown
  headers: Headers
}

interface MockResponse {
  status?: number
  body?: unknown
  headers?: Record<string, string>
}

type Handler = (call: RecordedCall) => MockResponse | Promise<MockResponse>

/**
 * Minimal stand-in for the backend: tests register responses per method and
 * path ("GET events/12/") and inspect the calls the UI made.
 */
export function mockApi() {
  const handlers = new Map<string, Handler>()
  const calls: RecordedCall[] = []

  const fetchMock = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = new URL(String(input))
    const path = url.pathname.replace(new URL(API_BASE_URL).pathname, '').replace(/^\/+/, '')
    const method = (init?.method ?? 'GET') as Method
    const body = typeof init?.body === 'string' ? (JSON.parse(init.body) as unknown) : init?.body
    const call: RecordedCall = { method, path, query: url.searchParams, body, headers: new Headers(init?.headers) }
    calls.push(call)
    const handler = handlers.get(`${method} ${path}`)
    if (!handler) {
      return new Response(JSON.stringify({ error: { code: 'not_found', message: `No mock for ${method} ${path}`, details: {} } }), {
        status: 404,
        headers: { 'Content-Type': 'application/json' },
      })
    }
    const result = await handler(call)
    const status = result.status ?? 200
    return new Response(status === 204 ? null : JSON.stringify(result.body ?? {}), {
      status,
      headers: { 'Content-Type': 'application/json', ...result.headers },
    })
  })
  vi.stubGlobal('fetch', fetchMock)

  return {
    calls,
    /** Respond to `METHOD path` (path relative to /api, e.g. "events/1/"). */
    on(route: string, response: MockResponse | Handler) {
      handlers.set(route, typeof response === 'function' ? response : () => response)
      return this
    },
    /** Error envelope helper. */
    error(status: number, code: string, message: string, details: Record<string, unknown> = {}): MockResponse {
      return { status, body: { error: { code, message, details } } }
    },
    callsTo(route: string): RecordedCall[] {
      const [method, path] = route.split(' ')
      return calls.filter((c) => c.method === method && c.path === path)
    },
  }
}

export type MockApi = ReturnType<typeof mockApi>

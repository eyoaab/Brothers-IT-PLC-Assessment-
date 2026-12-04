import { API_BASE_URL } from './config'
import { ApiError, isApiErrorBody } from './errors'
import { tokens } from './tokens'
import type { Page } from './types'

type QueryValue = string | number | boolean | null | undefined
export type Query = Record<string, QueryValue>

export interface RequestOptions {
  method?: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE'
  body?: unknown
  query?: Query
  signal?: AbortSignal
  /** Send the access token (default true). */
  auth?: boolean
}

export function buildUrl(path: string, query?: Query): string {
  const url = new URL(`${API_BASE_URL}/${path.replace(/^\/+/, '')}`)
  for (const [key, value] of Object.entries(query ?? {})) {
    if (value !== undefined && value !== null && value !== '') url.searchParams.set(key, String(value))
  }
  return url.toString()
}

let refreshing: Promise<boolean> | null = null

/**
 * Exchange the refresh token for a new pair. Concurrent callers share one
 * request: refresh tokens are single-use, so two parallel refreshes would log
 * the user out.
 */
export function refreshSession(): Promise<boolean> {
  refreshing ??= (async () => {
    const refresh = tokens.refresh
    if (!refresh) return false
    try {
      const response = await fetch(buildUrl('auth/refresh/'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ refresh }),
      })
      if (!response.ok) {
        tokens.clear()
        return false
      }
      const pair = (await response.json()) as { access: string; refresh: string }
      tokens.set(pair.access, pair.refresh)
      return true
    } catch {
      return false
    } finally {
      refreshing = null
    }
  })()
  return refreshing
}

async function send(path: string, options: RequestOptions): Promise<Response> {
  const { method = 'GET', body, query, signal, auth = true } = options
  const headers: Record<string, string> = { Accept: 'application/json' }
  let payload: BodyInit | undefined
  if (body instanceof FormData) {
    payload = body
  } else if (body !== undefined) {
    headers['Content-Type'] = 'application/json'
    payload = JSON.stringify(body)
  }
  if (auth && tokens.access) headers.Authorization = `Bearer ${tokens.access}`
  try {
    return await fetch(buildUrl(path, query), { method, headers, body: payload, signal })
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error
    throw new ApiError(0, {
      code: 'network_error',
      message: 'Cannot reach the server. Check your connection and try again.',
      details: {},
    })
  }
}

async function sendWithRefresh(path: string, options: RequestOptions): Promise<Response> {
  let response = await send(path, options)
  if (response.status === 401 && options.auth !== false && tokens.refresh) {
    if (await refreshSession()) response = await send(path, options)
  }
  return response
}

async function toError(response: Response): Promise<ApiError> {
  let body: unknown = null
  try {
    body = await response.json()
  } catch {
    // Non-JSON error page (proxy, crash): fall through to a generic message.
  }
  if (isApiErrorBody(body)) return new ApiError(response.status, body.error)
  return new ApiError(response.status, {
    code: 'http_error',
    message: `The server responded with an error (${response.status}).`,
    details: {},
  })
}

/** Call the API and return the parsed JSON body; throws ApiError on failure. */
export async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const response = await sendWithRefresh(path, options)
  if (!response.ok) throw await toError(response)
  if (response.status === 204) return undefined as T
  return (await response.json()) as T
}

/** Download an authenticated file (PDF, CSV) and hand it to the browser. */
/** Largest page the API serves (StandardPagination.max_page_size). */
export const MAX_PAGE_SIZE = 100

/**
 * Every row of a paginated list, for option lists (selects, pickers) that must
 * not silently stop at one page. Reads page 1, then the remaining pages in
 * parallel, and returns them as a single page so callers keep the same shape.
 */
export async function requestAll<T>(path: string, query: Query = {}): Promise<Page<T>> {
  const fetchPage = (page: number) => request<Page<T>>(path, { query: { ...query, page, page_size: MAX_PAGE_SIZE } })
  const first = await fetchPage(1)
  const rest = await Promise.all(Array.from({ length: Math.max(0, first.total_pages - 1) }, (_, i) => fetchPage(i + 2)))
  const results = [first, ...rest].flatMap((page) => page.results)
  return { count: first.count, total_pages: 1, page: 1, page_size: results.length, next: null, previous: null, results }
}

export async function download(path: string, fallbackName: string, query?: Query): Promise<void> {
  const response = await sendWithRefresh(path, { query })
  if (!response.ok) throw await toError(response)
  const blob = await response.blob()
  const disposition = response.headers.get('Content-Disposition') ?? ''
  const filename = /filename="?([^"]+)"?/.exec(disposition)?.[1] ?? fallbackName
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

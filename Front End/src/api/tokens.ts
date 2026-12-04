/**
 * Token storage. The short-lived access token stays in memory only; the
 * refresh token is kept in localStorage so a reload keeps the session. The
 * backend rotates and blacklists refresh tokens, so a stolen one is single-use.
 */
const REFRESH_KEY = 'tickets.refresh'

let accessToken: string | null = null
type Listener = (signedIn: boolean) => void
const listeners = new Set<Listener>()

export const tokens = {
  get access(): string | null {
    return accessToken
  },
  get refresh(): string | null {
    return localStorage.getItem(REFRESH_KEY)
  },
  set(access: string, refresh: string): void {
    accessToken = access
    localStorage.setItem(REFRESH_KEY, refresh)
    listeners.forEach((listener) => listener(true))
  },
  clear(): void {
    const hadSession = accessToken !== null || localStorage.getItem(REFRESH_KEY) !== null
    accessToken = null
    localStorage.removeItem(REFRESH_KEY)
    if (hadSession) listeners.forEach((listener) => listener(false))
  },
  subscribe(listener: Listener): () => void {
    listeners.add(listener)
    return () => listeners.delete(listener)
  },
}

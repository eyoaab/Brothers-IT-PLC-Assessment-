import { useQueryClient } from '@tanstack/react-query'
import { createContext, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react'
import { authApi, tokens, type User } from '@/api'
import { refreshSession } from '@/api/client'

type AuthStatus = 'loading' | 'anonymous' | 'authenticated'

export interface AuthState {
  status: AuthStatus
  user: User | null
  login: (email: string, password: string) => Promise<User>
  logout: () => Promise<void>
  /** Replace the cached user after a profile change. */
  setUser: (user: User) => void
}

export const AuthContext = createContext<AuthState | null>(null)

export function AuthProvider({ children }: { children: ReactNode }) {
  const queryClient = useQueryClient()
  const [user, setUser] = useState<User | null>(null)
  const [status, setStatus] = useState<AuthStatus>(tokens.refresh ? 'loading' : 'anonymous')

  // Restore the session from the stored refresh token.
  useEffect(() => {
    if (!tokens.refresh) return
    let active = true
    ;(async () => {
      const restored = tokens.access !== null || (await refreshSession())
      const me = restored ? await authApi.me().catch(() => null) : null
      if (!active) return
      setUser(me)
      setStatus(me ? 'authenticated' : 'anonymous')
    })()
    return () => {
      active = false
    }
  }, [])

  // A failed refresh anywhere in the app ends the session.
  useEffect(
    () =>
      tokens.subscribe((signedIn) => {
        if (!signedIn) {
          setUser(null)
          setStatus('anonymous')
          queryClient.clear()
        }
      }),
    [queryClient],
  )

  const login = useCallback(async (email: string, password: string) => {
    const result = await authApi.login(email, password)
    tokens.set(result.access, result.refresh)
    setUser(result.user)
    setStatus('authenticated')
    return result.user
  }, [])

  const logout = useCallback(async () => {
    const refresh = tokens.refresh
    if (refresh) await authApi.logout(refresh).catch(() => undefined)
    tokens.clear()
    setUser(null)
    setStatus('anonymous')
    queryClient.clear()
  }, [queryClient])

  const value = useMemo<AuthState>(
    () => ({ status, user, login, logout, setUser }),
    [status, user, login, logout],
  )
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

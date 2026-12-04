import { createContext } from 'react'
import type { User } from '@/api'

export type AuthStatus = 'loading' | 'anonymous' | 'authenticated'

export interface AuthState {
  status: AuthStatus
  user: User | null
  login: (email: string, password: string) => Promise<User>
  logout: () => Promise<void>
  /** Replace the cached user after a profile change. */
  setUser: (user: User) => void
}

export const AuthContext = createContext<AuthState | null>(null)

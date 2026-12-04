import { QueryClientProvider, type QueryClient } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { AuthProvider } from '@/auth/AuthContext'
import { ToastProvider } from '@/components/ui/Toast'
import { AppRoutes } from './AppRoutes'

/** Providers shared by the app and the tests (the router is supplied by the caller). */
export function AppProviders({ client, children }: { client: QueryClient; children: ReactNode }) {
  return (
    <QueryClientProvider client={client}>
      <AuthProvider>
        <ToastProvider>{children}</ToastProvider>
      </AuthProvider>
    </QueryClientProvider>
  )
}

export function App({ client }: { client: QueryClient }) {
  return (
    <AppProviders client={client}>
      <AppRoutes />
    </AppProviders>
  )
}

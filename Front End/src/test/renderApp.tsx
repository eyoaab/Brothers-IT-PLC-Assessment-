import { render } from '@testing-library/react'
import { MemoryRouter } from 'react-router-dom'
import type { User } from '@/api'
import { tokens } from '@/api/tokens'
import { AppProviders } from '@/app/App'
import { AppRoutes } from '@/app/AppRoutes'
import { createQueryClient } from '@/app/queryClient'
import type { MockApi } from './mockApi'

/**
 * Render the real application at `path`. With `user`, the session is
 * restored the way a reload would: tokens in storage, then GET auth/me/.
 */
export function renderApp(path: string, { api, user }: { api: MockApi; user?: User }) {
  if (user) {
    tokens.set('test-access', 'test-refresh')
    api.on('GET auth/me/', { body: user })
  }
  const client = createQueryClient()
  client.setDefaultOptions({ queries: { retry: false, staleTime: 0 } })
  return render(
    <MemoryRouter initialEntries={[path]}>
      <AppProviders client={client}>
        <AppRoutes />
      </AppProviders>
    </MemoryRouter>,
  )
}

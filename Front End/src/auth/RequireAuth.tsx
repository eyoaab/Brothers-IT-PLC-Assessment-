import type { ReactNode } from 'react'
import { Navigate, useLocation } from 'react-router-dom'
import type { Role } from '@/api'
import { PageLoader } from '@/components/ui/States'
import { ErrorState } from '@/components/ui/States'
import { useAuth } from './useAuth'

/**
 * Route guard for convenience only: it hides screens a role cannot use. Every
 * request is still authorized by the backend.
 */
export function RequireAuth({ roles, children }: { roles?: readonly Role[]; children: ReactNode }) {
  const { status, user } = useAuth()
  const location = useLocation()

  if (status === 'loading') return <PageLoader />
  if (!user) return <Navigate to="/login" replace state={{ from: location.pathname + location.search }} />
  if (roles && !roles.includes(user.role)) {
    return <ErrorState title="Not available for your account" message="This page belongs to a different role." />
  }
  return <>{children}</>
}

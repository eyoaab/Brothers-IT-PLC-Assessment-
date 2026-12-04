import type { ReactNode } from 'react'
import { useCurrentUser } from '@/auth/useAuth'
import { Card } from '@/components/ui/Card'
import { EmptyState } from '@/components/ui/States'

/** Organizer tools need an approved profile (the backend refuses them otherwise). */
export function ApprovalGate({ children }: { children: ReactNode }) {
  const user = useCurrentUser()
  const status = user.organizer_profile?.status
  if (user.role !== 'organizer' || status === 'approved') return <>{children}</>
  return (
    <Card>
      <EmptyState
        icon="users"
        title={status === 'rejected' ? 'Organizer application rejected' : 'Awaiting approval'}
        message={
          status === 'rejected'
            ? `An administrator rejected this organizer account.${user.organizer_profile?.review_notes ? ` Notes: ${user.organizer_profile.review_notes}` : ''}`
            : 'An administrator is reviewing your organizer account. You can create events and sell tickets once it is approved.'
        }
      />
    </Card>
  )
}

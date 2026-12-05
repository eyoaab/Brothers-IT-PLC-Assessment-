import { Outlet } from 'react-router-dom'
import { NAVIGATION } from '@/auth/roles'
import { useCurrentUser } from '@/auth/useAuth'
import { TopBar } from './TopBar'

/** Signed-in area: the role's links in the top bar, content centred below. */
export function AppLayout() {
  const user = useCurrentUser()
  return (
    <div className="flex min-h-screen flex-col">
      <TopBar links={NAVIGATION[user.role]} />
      <main className="mx-auto w-full max-w-[1200px] flex-1 px-4 py-6 sm:px-6 lg:py-8">
        <Outlet />
      </main>
    </div>
  )
}

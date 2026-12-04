import { Link, useNavigate } from 'react-router-dom'
import { ROLE_LABELS } from '@/auth/roles'
import { useAuth } from '@/auth/useAuth'
import { buttonClass } from '../ui/buttonClass'
import { Icon } from '../ui/Icon'

export function UserMenu() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <Link to="/login" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
          Sign in
        </Link>
        <Link to="/register" className={buttonClass({ size: 'sm' })}>
          Create account
        </Link>
      </div>
    )
  }
  const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.email
  return (
    <div className="flex items-center gap-1">
      <Link to="/app/profile" className="flex items-center gap-2 rounded-lg px-2 py-1.5 hover:bg-zinc-100" title="Profile">
        <span className="flex size-7 items-center justify-center rounded-full bg-zinc-100 text-xs font-semibold text-zinc-700 uppercase">
          {name.slice(0, 1)}
        </span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-40 truncate text-sm font-medium text-zinc-900">{name}</span>
          <span className="block text-xs text-zinc-500">{ROLE_LABELS[user.role]}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={async () => {
          await logout()
          navigate('/login')
        }}
        className="rounded-lg p-2 text-zinc-500 hover:bg-zinc-100 hover:text-zinc-900"
        aria-label="Sign out"
        title="Sign out"
      >
        <Icon name="logout" />
      </button>
    </div>
  )
}

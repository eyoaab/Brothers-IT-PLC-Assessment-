import { Link, useNavigate } from 'react-router-dom'
import { ROLE_LABELS } from '@/auth/roles'
import { useAuth } from '@/auth/useAuth'
import { ThemeToggle } from '@/theme/ThemeToggle'
import { buttonClass } from '../ui/buttonClass'
import { Icon } from '../ui/Icon'

function initials(name: string) {
  const parts = name.split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}

/** Header actions: theme switch, then sign-in links or the signed-in account. */
export function UserMenu() {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const divider = <span aria-hidden="true" className="mx-1 h-4 w-px bg-line" />

  if (!user) {
    return (
      <div className="flex items-center gap-1.5">
        <ThemeToggle />
        {divider}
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
      <ThemeToggle />
      {divider}
      <Link to="/app/profile" className="flex items-center gap-2.5 rounded px-2 py-1 transition-colors hover:bg-muted" title="Profile">
        <span className="flex size-7 items-center justify-center rounded-full bg-ink text-[10px] font-semibold text-canvas">{initials(name)}</span>
        <span className="hidden text-left leading-tight sm:block">
          <span className="block max-w-40 truncate text-sm font-medium text-ink">{name}</span>
          <span className="block text-xs text-dim">{ROLE_LABELS[user.role]}</span>
        </span>
      </Link>
      <button
        type="button"
        onClick={async () => {
          await logout()
          navigate('/login')
        }}
        className="flex size-8 items-center justify-center rounded text-dim transition-colors hover:bg-muted hover:text-ink"
        aria-label="Sign out"
        title="Sign out"
      >
        <Icon name="logout" className="size-4" />
      </button>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { NAVIGATION, ROLE_LABELS } from '@/auth/roles'
import { useAuth } from '@/auth/useAuth'
import { useTheme } from '@/theme/theme'
import { ThemeToggle } from '@/theme/ThemeToggle'
import { Button } from '../ui/Button'
import { buttonClass } from '../ui/buttonClass'
import { Dialog } from '../ui/Dialog'
import { Icon, type IconGlyph } from '../ui/Icon'

function initials(name: string) {
  const parts = name.split(/[\s@.]+/).filter(Boolean)
  return ((parts[0]?.[0] ?? '') + (parts[1]?.[0] ?? '')).toUpperCase() || '?'
}

const itemClass = 'flex w-full items-center gap-3 rounded-md px-3 py-2 text-left text-sm text-ink transition-colors hover:bg-muted'

function MenuLink({ to, icon, label, onClick }: { to: string; icon: IconGlyph; label: string; onClick: () => void }) {
  return (
    <Link to={to} role="menuitem" onClick={onClick} className={itemClass}>
      <Icon name={icon} className="size-4 text-dim" />
      {label}
    </Link>
  )
}

/** Top-bar account area: sign-in links, or an avatar that opens the account menu. */
export function UserMenu() {
  const { user, logout } = useAuth()
  const { theme, toggle } = useTheme()
  const navigate = useNavigate()
  const [open, setOpen] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const [signingOut, setSigningOut] = useState(false)
  const ref = useRef<HTMLDivElement>(null)

  // Close the menu on an outside click or Escape.
  useEffect(() => {
    if (!open) return
    const onPointer = (event: PointerEvent) => {
      if (!ref.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKey = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false)
    document.addEventListener('pointerdown', onPointer)
    document.addEventListener('keydown', onKey)
    return () => {
      document.removeEventListener('pointerdown', onPointer)
      document.removeEventListener('keydown', onKey)
    }
  }, [open])

  if (!user) {
    return (
      <div className="flex items-center gap-2">
        <ThemeToggle />
        <Link to="/login" className={buttonClass({ variant: 'ghost', size: 'sm' })}>
          Sign in
        </Link>
        <Link to="/register" className={buttonClass({ size: 'sm' })}>
          Register
        </Link>
      </div>
    )
  }

  const name = [user.first_name, user.last_name].filter(Boolean).join(' ') || user.email
  const close = () => setOpen(false)
  const shortcuts = NAVIGATION[user.role].slice(0, 4)

  return (
    <div ref={ref} className="relative">
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label="Account menu"
        className="flex items-center gap-2 rounded-full p-0.5 transition hover:ring-2 hover:ring-line-strong"
      >
        <span className="flex size-8 items-center justify-center rounded-full bg-accent-soft text-xs font-semibold text-accent">{initials(name)}</span>
      </button>

      {open && (
        <div role="menu" aria-label="Account" className="popover-in absolute top-full right-0 z-40 mt-2 w-72 rounded-lg border border-line bg-surface p-2 shadow-popover">
          <div className="flex items-center gap-3 px-3 py-2.5">
            <span className="flex size-11 shrink-0 items-center justify-center rounded-full bg-accent-soft text-sm font-semibold text-accent">{initials(name)}</span>
            <div className="min-w-0">
              <p className="truncate text-sm font-semibold text-ink">{name}</p>
              {name !== user.email && <p className="truncate text-xs text-dim">{user.email}</p>}
              <p className="mt-0.5 text-xs font-medium text-accent">{ROLE_LABELS[user.role]}</p>
            </div>
          </div>

          {/* Quick tiles for the role's main screens. */}
          <div className="mt-1 grid grid-cols-2 gap-1.5 px-1 pb-2">
            {shortcuts.map((item) => (
              <Link
                key={item.to}
                to={item.to}
                role="menuitem"
                onClick={close}
                className="flex flex-col items-start gap-1.5 rounded-md bg-surface-2 px-3 py-2.5 text-xs text-ink transition-colors hover:bg-muted"
              >
                <Icon name={item.icon} className="size-4 text-accent" />
                {item.label}
              </Link>
            ))}
          </div>

          <div className="border-t border-line pt-1.5">
            <MenuLink to="/app/profile" icon="user" label="Profile" onClick={close} />
            <button type="button" role="menuitem" onClick={toggle} className={itemClass}>
              <Icon name={theme === 'dark' ? 'sun' : 'moon'} className="size-4 text-dim" />
              Appearance
              <span className="ml-auto text-xs text-dim">{theme === 'dark' ? 'Dark' : 'Light'}</span>
            </button>
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                close()
                setConfirming(true)
              }}
              className={itemClass}
            >
              <Icon name="logout" className="size-4 text-dim" />
              Sign out
            </button>
          </div>
        </div>
      )}

      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title="Sign out?"
        icon="logout"
        tone="warning"
        description={`You are signed in as ${user.email}. You will need your password to sign in again.`}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              Stay signed in
            </Button>
            <Button
              loading={signingOut}
              onClick={async () => {
                setSigningOut(true)
                await logout()
                setConfirming(false)
                navigate('/login')
              }}
            >
              Sign out
            </Button>
          </>
        }
      />
    </div>
  )
}

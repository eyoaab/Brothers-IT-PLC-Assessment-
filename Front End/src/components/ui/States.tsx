import type { ReactNode } from 'react'
import { errorMessage } from '@/api/errors'
import { cn } from '@/lib/cn'
import { Button } from './Button'
import { Icon } from './Icon'
import { Spinner } from './Spinner'

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-48 items-center justify-center gap-3 text-sm text-dim">
      <Spinner className="text-dim" />
      {label}
    </div>
  )
}

export function ErrorState({
  title = 'Something went wrong',
  message,
  error,
  onRetry,
}: {
  title?: string
  message?: string
  error?: unknown
  onRetry?: () => void
}) {
  return (
    <div role="alert" className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <span className="text-danger">
        <Icon name="alert" />
      </span>
      <div>
        <p className="font-medium text-ink">{title}</p>
        <p className="mt-1 text-sm text-dim">{message ?? errorMessage(error)}</p>
      </div>
      {onRetry && (
        <Button variant="secondary" size="sm" onClick={onRetry}>
          Try again
        </Button>
      )}
    </div>
  )
}

export function EmptyState({ title, message, action, icon = 'search' }: {
  title: string
  message?: string
  action?: ReactNode
  icon?: 'search' | 'ticket' | 'calendar' | 'receipt' | 'wallet' | 'users'
}) {
  return (
    <div className="flex flex-col items-center justify-center gap-3 px-6 py-14 text-center">
      <span className="text-dim">
        <Icon name={icon} />
      </span>
      <div>
        <p className="font-medium text-ink">{title}</p>
        {message && <p className="mt-1 max-w-sm text-sm text-dim">{message}</p>}
      </div>
      {action}
    </div>
  )
}

type AlertTone = 'error' | 'success' | 'info' | 'warning'
const ALERT: Record<AlertTone, string> = {
  error: 'border-danger/30 bg-danger-soft text-danger',
  success: 'border-success/30 bg-success-soft text-success',
  info: 'border-info/25 bg-info-soft text-info',
  warning: 'border-warning/30 bg-warning-soft text-warning',
}

export function Alert({ tone = 'info', children, className }: { tone?: AlertTone; children: ReactNode; className?: string }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded border px-3.5 py-2.5 text-sm', ALERT[tone], className)}>
      {children}
    </div>
  )
}

/** Shows an API error from a mutation, if any. */
export function MutationError({ error }: { error: unknown }) {
  if (!error) return null
  return <Alert tone="error">{errorMessage(error)}</Alert>
}

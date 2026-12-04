import type { ReactNode } from 'react'
import { errorMessage } from '@/api/errors'
import { cn } from '@/lib/cn'
import { Button } from './Button'
import { Icon } from './Icon'
import { Spinner } from './Spinner'

export function PageLoader({ label = 'Loading…' }: { label?: string }) {
  return (
    <div role="status" className="flex min-h-48 items-center justify-center gap-3 text-sm text-slate-500">
      <Spinner className="text-brand-600" />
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
      <span className="flex size-12 items-center justify-center rounded-2xl bg-red-50 text-red-600 ring-8 ring-red-50/40">
        <Icon name="alert" />
      </span>
      <div>
        <p className="font-medium text-slate-900">{title}</p>
        <p className="mt-1 text-sm text-slate-500">{message ?? errorMessage(error)}</p>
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
      <span className="flex size-12 items-center justify-center rounded-2xl bg-brand-50 text-brand-600 ring-8 ring-brand-50/40">
        <Icon name={icon} />
      </span>
      <div>
        <p className="font-medium text-slate-900">{title}</p>
        {message && <p className="mt-1 max-w-sm text-sm text-slate-500">{message}</p>}
      </div>
      {action}
    </div>
  )
}

type AlertTone = 'error' | 'success' | 'info' | 'warning'
const ALERT: Record<AlertTone, string> = {
  error: 'border-red-200 bg-red-50 text-red-800',
  success: 'border-emerald-200 bg-emerald-50 text-emerald-800',
  info: 'border-brand-200 bg-brand-50 text-brand-800',
  warning: 'border-amber-200 bg-amber-50 text-amber-900',
}

export function Alert({ tone = 'info', children, className }: { tone?: AlertTone; children: ReactNode; className?: string }) {
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={cn('rounded-xl border px-4 py-3 text-sm', ALERT[tone], className)}>
      {children}
    </div>
  )
}

/** Shows an API error from a mutation, if any. */
export function MutationError({ error }: { error: unknown }) {
  if (!error) return null
  return <Alert tone="error">{errorMessage(error)}</Alert>
}

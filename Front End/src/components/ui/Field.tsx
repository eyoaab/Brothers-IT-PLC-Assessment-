import { useId, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'

const control =
  'block w-full rounded-lg border bg-white px-3 text-sm text-slate-900 placeholder:text-slate-400 ' +
  'transition-colors shadow-sm focus:outline-none focus:ring-4 focus:ring-brand-500/15 disabled:bg-slate-50 disabled:text-slate-500'

function controlClass(invalid: boolean, extra?: string) {
  return cn(control, invalid ? 'border-red-400 focus:border-red-500' : 'border-slate-200 hover:border-slate-300 focus:border-brand-500', extra)
}

interface FieldProps {
  label: string
  error?: string
  hint?: ReactNode
  className?: string
  children: (props: { id: string; invalid: boolean; describedBy?: string }) => ReactNode
}

/** Label + control + hint/error, wired up for screen readers. */
export function Field({ label, error, hint, className, children }: FieldProps) {
  const id = useId()
  const messageId = `${id}-message`
  return (
    <div className={cn('space-y-1.5', className)}>
      <label htmlFor={id} className="block text-sm font-medium text-slate-700">
        {label}
      </label>
      {children({ id, invalid: !!error, describedBy: error || hint ? messageId : undefined })}
      {error ? (
        <p id={messageId} className="text-xs text-red-600">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-xs text-slate-500">
          {hint}
        </p>
      ) : null}
    </div>
  )
}

type Labelled = { label: string; error?: string; hint?: ReactNode; wrapperClassName?: string }

export function TextField({ label, error, hint, wrapperClassName, className, ...input }: ComponentProps<'input'> & Labelled) {
  return (
    <Field label={label} error={error} hint={hint} className={wrapperClassName}>
      {({ id, invalid, describedBy }) => (
        <input
          id={id}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={controlClass(invalid, cn('h-10', className))}
          {...input}
        />
      )}
    </Field>
  )
}

export function SelectField({ label, error, hint, wrapperClassName, className, children, ...select }: ComponentProps<'select'> & Labelled) {
  return (
    <Field label={label} error={error} hint={hint} className={wrapperClassName}>
      {({ id, invalid, describedBy }) => (
        <select
          id={id}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={controlClass(invalid, cn('h-10 pr-8', className))}
          {...select}
        >
          {children}
        </select>
      )}
    </Field>
  )
}

export function TextAreaField({ label, error, hint, wrapperClassName, className, ...textarea }: ComponentProps<'textarea'> & Labelled) {
  return (
    <Field label={label} error={error} hint={hint} className={wrapperClassName}>
      {({ id, invalid, describedBy }) => (
        <textarea
          id={id}
          aria-invalid={invalid || undefined}
          aria-describedby={describedBy}
          className={controlClass(invalid, cn('min-h-24 py-2', className))}
          {...textarea}
        />
      )}
    </Field>
  )
}

/** Unlabelled control for toolbars (search boxes, filters); pass aria-label. */
export function Input({ className, ...input }: ComponentProps<'input'>) {
  return <input className={controlClass(false, cn('h-10', className))} {...input} />
}

export function Select({ className, ...select }: ComponentProps<'select'>) {
  return <select className={controlClass(false, cn('h-10 pr-8', className))} {...select} />
}

export function Checkbox({ label, className, ...input }: Omit<ComponentProps<'input'>, 'type'> & { label: ReactNode }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-2 text-sm text-slate-700', className)}>
      <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" {...input} />
      {label}
    </label>
  )
}

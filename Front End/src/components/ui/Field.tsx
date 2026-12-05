import { useId, useState, type ComponentProps, type ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { Icon } from './Icon'

const control =
  'block w-full rounded-lg border bg-surface px-3 text-sm text-ink placeholder:text-dim/70 ' +
  'transition-colors focus:border-accent focus:outline-none focus:ring-3 focus:ring-accent/15 disabled:bg-surface-2 disabled:text-dim'

/** Marks an empty date/time input so its dd/mm/yyyy template can be shown faded. */
function emptyDate(input: ComponentProps<'input'>) {
  const isDate = input.type === 'date' || input.type === 'datetime-local' || input.type === 'time'
  return isDate && !input.value ? '' : undefined
}

function controlClass(invalid: boolean, extra?: string) {
  return cn(control, invalid ? 'border-danger focus:border-danger focus:ring-danger/15' : 'border-line-strong hover:border-dim/50', extra)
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
      <label htmlFor={id} className="block text-sm font-medium text-ink">
        {label}
      </label>
      {children({ id, invalid: !!error, describedBy: error || hint ? messageId : undefined })}
      {error ? (
        <p id={messageId} className="text-xs text-danger">
          {error}
        </p>
      ) : hint ? (
        <p id={messageId} className="text-xs text-dim">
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
          className={controlClass(invalid, cn('h-9', className))}
          data-empty={emptyDate(input)}
          {...input}
        />
      )}
    </Field>
  )
}

/** Password input with a show / hide toggle at the end of the field. */
export function PasswordField({ label, error, hint, wrapperClassName, className, ...input }: Omit<ComponentProps<'input'>, 'type'> & Labelled) {
  const [visible, setVisible] = useState(false)
  return (
    <Field label={label} error={error} hint={hint} className={wrapperClassName}>
      {({ id, invalid, describedBy }) => (
        <div className="relative">
          <input
            id={id}
            type={visible ? 'text' : 'password'}
            aria-invalid={invalid || undefined}
            aria-describedby={describedBy}
            autoCapitalize="off"
            spellCheck={false}
            className={controlClass(invalid, cn('h-9 pr-10', className))}
            {...input}
          />
          <button
            type="button"
            onClick={() => setVisible((value) => !value)}
            aria-label={visible ? `Hide ${label.toLowerCase()}` : `Show ${label.toLowerCase()}`}
            aria-pressed={visible}
            title={visible ? 'Hide password' : 'Show password'}
            disabled={input.disabled}
            className="absolute inset-y-0 right-0 flex w-10 items-center justify-center rounded-r-lg text-dim transition-colors hover:text-ink focus-visible:outline-offset-[-2px] disabled:opacity-50"
          >
            <Icon name={visible ? 'eye-off' : 'eye'} className="size-4" />
          </button>
        </div>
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
          className={controlClass(invalid, cn('h-9 pr-8', className))}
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
  return <input className={controlClass(false, cn('h-9', className))} data-empty={emptyDate(input)} {...input} />
}

export function Select({ className, ...select }: ComponentProps<'select'>) {
  return <select className={controlClass(false, cn('h-9 pr-8', className))} {...select} />
}

export function Checkbox({ label, className, ...input }: Omit<ComponentProps<'input'>, 'type'> & { label: ReactNode }) {
  return (
    <label className={cn('flex cursor-pointer items-center gap-2 text-sm text-ink', className)}>
      <input type="checkbox" className="size-4 rounded border-line-strong accent-accent" {...input} />
      {label}
    </label>
  )
}

import type { ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { Icon } from './Icon'

export function PageHeader({ title, description, actions, back, eyebrow }: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  back?: { to: string; label: string }
  /** Small uppercase kicker above the title. */
  eyebrow?: string
}) {
  return (
    <header className="mb-8">
      {back && (
        <Link to={back.to} className="mb-4 inline-flex items-center gap-1.5 text-sm text-dim transition-colors hover:text-ink">
          <Icon name="arrow-left" className="size-3.5" />
          {back.label}
        </Link>
      )}
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="min-w-0">
          {eyebrow && <p className="eyebrow mb-2">{eyebrow}</p>}
          <h1 className="text-2xl font-semibold text-ink sm:text-[28px] sm:leading-9">{title}</h1>
          {description && <p className="mt-1.5 max-w-2xl text-sm text-dim">{description}</p>}
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
      </div>
    </header>
  )
}

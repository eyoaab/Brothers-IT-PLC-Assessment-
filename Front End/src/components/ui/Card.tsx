import type { ComponentProps, ReactNode } from 'react'
import { cn } from '@/lib/cn'
import { IconChip, type IconGlyph } from './Icon'

export function Card({ className, ...rest }: ComponentProps<'section'>) {
  return <section className={cn('rounded-lg border border-line bg-surface shadow-card', className)} {...rest} />
}

export function CardHeader({
  title,
  description,
  actions,
  icon,
}: {
  title: ReactNode
  description?: ReactNode
  actions?: ReactNode
  icon?: IconGlyph
}) {
  return (
    <div className="flex flex-wrap items-start justify-between gap-3 px-5 pt-5 pb-3">
      <div className="min-w-0">
        <h2 className="flex items-center gap-2.5 text-[15px] font-semibold text-ink">
          {icon && <IconChip name={icon} size="sm" />}
          {title}
        </h2>
        {description && <p className="mt-0.5 text-sm text-dim">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  )
}

export function CardBody({ className, ...rest }: ComponentProps<'div'>) {
  return <div className={cn('p-5', className)} {...rest} />
}

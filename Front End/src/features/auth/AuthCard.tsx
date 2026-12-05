import type { ReactNode } from 'react'

/** Centered sign-in / registration panel. */
export function AuthCard({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-[420px] sm:py-4">
      <div className="rounded-2xl border border-line bg-surface px-6 py-8 sm:px-8">
        <h1 className="text-2xl font-semibold text-ink">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-dim">{description}</p>}
        <div className="mt-7">{children}</div>
      </div>
      {footer && <div className="mt-5 text-center text-sm text-dim">{footer}</div>}
    </div>
  )
}

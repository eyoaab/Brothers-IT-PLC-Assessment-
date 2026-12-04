import type { ReactNode } from 'react'

/** Centered form layout for sign-in and registration. */
export function AuthCard({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto w-full max-w-md py-6 sm:py-10">
      <h1 className="text-2xl font-semibold tracking-tight text-slate-900">{title}</h1>
      {description && <p className="mt-2 text-sm text-slate-500">{description}</p>}
      <div className="mt-8">{children}</div>
      {footer && <div className="mt-8 text-sm text-slate-500">{footer}</div>}
    </div>
  )
}

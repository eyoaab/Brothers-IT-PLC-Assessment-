import type { ReactNode } from 'react'
import { Icon } from '@/components/ui/Icon'

const HIGHLIGHTS = [
  { icon: 'ticket', text: 'Instant e-tickets with a unique QR code' },
  { icon: 'scan', text: 'Fast, fraud-proof entry at the gate' },
  { icon: 'wallet', text: 'Transparent payouts for organizers' },
] as const

/** Split layout for sign-in and registration: brand panel + form. */
export function AuthCard({ title, description, children, footer }: { title: string; description?: string; children: ReactNode; footer?: ReactNode }) {
  return (
    <div className="mx-auto grid w-full max-w-5xl overflow-hidden rounded-3xl border border-slate-200/80 bg-white shadow-lift lg:grid-cols-[minmax(0,5fr)_minmax(0,6fr)] lg:my-4">
      <aside className="relative hidden overflow-hidden bg-gradient-to-br from-brand-600 via-brand-700 to-brand-950 p-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div aria-hidden="true" className="bg-dots absolute inset-0 [mask-image:linear-gradient(to_bottom,black,transparent)]" />
        <div aria-hidden="true" className="absolute -right-24 -bottom-24 size-72 rounded-full bg-fuchsia-500/30 blur-3xl" />
        <div className="relative">
          <span className="inline-flex items-center rounded-full bg-white/10 px-3 py-1 text-xs font-medium ring-1 ring-white/20">Brothers Tickets</span>
          <h2 className="mt-6 text-3xl leading-tight font-bold tracking-tight">Every great night out starts with a ticket.</h2>
          <p className="mt-3 text-brand-100">Discover events, book in seconds and walk straight in.</p>
        </div>
        <ul className="relative mt-10 space-y-4">
          {HIGHLIGHTS.map((item) => (
            <li key={item.text} className="flex items-center gap-3 text-sm text-brand-50">
              <span className="flex size-9 shrink-0 items-center justify-center rounded-xl bg-white/10 ring-1 ring-white/15">
                <Icon name={item.icon} className="size-4.5" />
              </span>
              {item.text}
            </li>
          ))}
        </ul>
      </aside>
      <div className="p-6 sm:p-10">
        <h1 className="text-2xl font-bold tracking-tight text-slate-900">{title}</h1>
        {description && <p className="mt-1.5 text-sm text-slate-500">{description}</p>}
        <div className="mt-7">{children}</div>
        {footer && <div className="mt-6 border-t border-slate-100 pt-5 text-center text-sm text-slate-500">{footer}</div>}
      </div>
    </div>
  )
}

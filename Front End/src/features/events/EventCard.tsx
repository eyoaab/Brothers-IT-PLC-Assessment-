import { Link } from 'react-router-dom'
import type { Event } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { Icon } from '@/components/ui/Icon'
import { cn } from '@/lib/cn'
import { formatMoney } from '@/lib/format'
import { CATEGORY_META } from './categories'
import { EventCover } from './EventCover'

const month = new Intl.DateTimeFormat(undefined, { month: 'short' })
const weekdayTime = new Intl.DateTimeFormat(undefined, { weekday: 'short', hour: '2-digit', minute: '2-digit' })

/** Below this many tickets the card warns that the event is selling out. */
const FEW_LEFT = 50

export function EventCard({ event, to }: { event: Event; to: string }) {
  const start = new Date(event.start_at)
  const meta = CATEGORY_META[event.category]
  const published = event.status === 'published'
  const soldOut = published && event.tickets_available === 0
  const fewLeft = published && !soldOut && event.tickets_available <= FEW_LEFT
  return (
    <Link
      to={to}
      className="group flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-surface transition duration-200 hover:-translate-y-0.5 hover:border-line-strong hover:shadow-xl hover:shadow-panel/10"
    >
      <div className="relative aspect-[16/9] overflow-hidden">
        <EventCover event={event} className="transition-transform duration-500 group-hover:scale-[1.04]" />

        {/* Calendar leaf with the event day. */}
        <div className="absolute top-3 left-3 flex w-12 flex-col items-center overflow-hidden rounded-xl bg-surface text-center shadow-sm">
          <span className="w-full bg-highlight py-0.5 text-[10px] font-semibold tracking-wider text-highlight-fg uppercase">{month.format(start)}</span>
          <span className="py-1 text-lg leading-none font-bold text-ink tabular-nums">{start.getDate()}</span>
        </div>

        <span className="absolute top-3 right-3 inline-flex items-center gap-1.5 rounded-full bg-black/35 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-sm">
          <Icon name={meta.icon} className="size-3.5" />
          {meta.label}
        </span>

        {!published && (
          <span className="absolute bottom-3 left-3 rounded-lg bg-surface px-2 py-1 shadow-sm">
            <StatusBadge status={event.status} />
          </span>
        )}
      </div>

      <div className="flex flex-1 flex-col p-4 sm:p-5">
        <h3 className="line-clamp-2 text-base leading-snug font-semibold text-ink group-hover:text-accent">{event.title}</h3>
        <ul className="mt-2.5 space-y-1.5 text-sm text-dim">
          <li className="flex items-center gap-2">
            <Icon name="clock" className="size-4 text-dim/80" />
            {weekdayTime.format(start)}
          </li>
          <li className="flex min-w-0 items-center gap-2">
            <Icon name="map-pin" className="size-4 text-dim/80" />
            <span className="truncate">{event.venue}</span>
          </li>
        </ul>

        <div className="mt-auto flex items-end justify-between gap-3 pt-4">
          <div>
            <p className="text-xs text-dim">{event.min_price ? 'Tickets from' : 'Tickets'}</p>
            <p className="text-base font-bold text-ink tabular-nums">{event.min_price ? formatMoney(event.min_price) : 'Not on sale yet'}</p>
          </div>
          <div className="flex items-center gap-2">
            {published && (
              <span
                className={cn(
                  'rounded-full px-2.5 py-1 text-xs font-medium',
                  soldOut ? 'bg-danger-soft text-danger' : fewLeft ? 'bg-warning-soft text-warning' : 'bg-success-soft text-success',
                )}
              >
                {soldOut ? 'Sold out' : fewLeft ? `Only ${event.tickets_available} left` : `${event.tickets_available} left`}
              </span>
            )}
            <span
              aria-hidden="true"
              className="flex size-8 items-center justify-center rounded-full bg-panel text-highlight transition group-hover:bg-highlight group-hover:text-highlight-fg"
            >
              <Icon name="arrow-right" className="size-4" />
            </span>
          </div>
        </div>
      </div>
    </Link>
  )
}

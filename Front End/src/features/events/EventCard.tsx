import { Link } from 'react-router-dom'
import type { Event } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { formatDateTime, formatMoney } from '@/lib/format'
import { EventCover } from './EventCover'

export function EventCard({ event, to }: { event: Event; to: string }) {
  const soldOut = event.status === 'published' && event.tickets_available === 0
  return (
    <Link to={to} className="group block">
      <div className="relative aspect-[2/1] overflow-hidden rounded-md border border-line transition-colors group-hover:border-line-strong">
        <EventCover event={event} className="transition-transform duration-500 group-hover:scale-[1.02]" />
        {event.status !== 'published' && (
          <span className="absolute top-3 left-3 rounded bg-surface px-2 py-1">
            <StatusBadge status={event.status} />
          </span>
        )}
      </div>
      <p className="mt-4 text-xs font-medium text-accent">{formatDateTime(event.start_at)}</p>
      <h3 className="mt-1 text-base font-semibold text-ink decoration-line-strong underline-offset-4 group-hover:underline">{event.title}</h3>
      <p className="mt-0.5 truncate text-sm text-dim">{event.venue}</p>
      <p className="mt-3 flex items-center justify-between border-t border-line pt-3 text-sm">
        <span className="text-dim">
          {event.min_price ? (
            <>
              From <span className="font-medium text-ink">{formatMoney(event.min_price)}</span>
            </>
          ) : (
            'No tickets yet'
          )}
        </span>
        {soldOut ? <span className="font-medium text-danger">Sold out</span> : <span className="text-dim">{event.tickets_available} left</span>}
      </p>
    </Link>
  )
}

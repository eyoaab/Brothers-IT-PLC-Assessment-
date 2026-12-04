import { Link } from 'react-router-dom'
import type { Event } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { formatDateTime, formatMoney } from '@/lib/format'
import { EventCover } from './EventCover'

export function EventCard({ event, to }: { event: Event; to: string }) {
  const soldOut = event.status === 'published' && event.tickets_available === 0
  return (
    <Link to={to} className="group block">
      <div className="relative aspect-[16/9] overflow-hidden rounded-lg">
        <EventCover event={event} className="transition-opacity group-hover:opacity-90" />
        {event.status !== 'published' && (
          <span className="absolute top-3 left-3">
            <StatusBadge status={event.status} />
          </span>
        )}
      </div>
      <p className="mt-4 text-sm text-brand-600">{formatDateTime(event.start_at)}</p>
      <h3 className="mt-1 font-semibold text-slate-900 group-hover:underline group-hover:underline-offset-4">{event.title}</h3>
      <p className="mt-1 truncate text-sm text-slate-500">{event.venue}</p>
      <p className="mt-3 flex items-center justify-between text-sm">
        <span className="text-slate-900">{event.min_price ? <>From <span className="font-medium">{formatMoney(event.min_price)}</span></> : <span className="text-slate-500">No tickets yet</span>}</span>
        {soldOut ? <span className="text-red-600">Sold out</span> : <span className="text-slate-500">{event.tickets_available} left</span>}
      </p>
    </Link>
  )
}

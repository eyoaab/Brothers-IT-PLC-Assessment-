import { Link } from 'react-router-dom'
import type { Event } from '@/api'
import { StatusBadge } from '@/components/ui/Badge'
import { Icon } from '@/components/ui/Icon'
import { formatDateTime, formatMoney } from '@/lib/format'
import { DateBadge } from './DateBadge'
import { EventCover } from './EventCover'

export function EventCard({ event, to }: { event: Event; to: string }) {
  const soldOut = event.status === 'published' && event.tickets_available === 0
  return (
    <Link
      to={to}
      className="group flex flex-col overflow-hidden rounded-xl border border-slate-200 bg-white transition hover:-translate-y-0.5 hover:shadow-md"
    >
      <div className="relative aspect-[16/9] overflow-hidden">
        <EventCover event={event} className="transition duration-300 group-hover:scale-[1.02]" />
        {event.status !== 'published' && (
          <span className="absolute top-3 left-3">
            <StatusBadge status={event.status} />
          </span>
        )}
      </div>
      <div className="flex flex-1 gap-3 p-4">
        <DateBadge value={event.start_at} />
        <div className="min-w-0 flex-1">
          <h3 className="truncate font-semibold text-slate-900">{event.title}</h3>
          <p className="mt-1 flex items-center gap-1 truncate text-sm text-slate-500">
            <Icon name="map-pin" className="size-3.5" />
            {event.venue}
          </p>
          <p className="mt-0.5 flex items-center gap-1 text-sm text-slate-500">
            <Icon name="clock" className="size-3.5" />
            {formatDateTime(event.start_at)}
          </p>
        </div>
      </div>
      <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 text-sm">
        <span className="text-slate-500">
          {event.min_price ? (
            <>
              From <span className="font-semibold text-slate-900">{formatMoney(event.min_price)}</span>
            </>
          ) : (
            'No tickets yet'
          )}
        </span>
        {soldOut ? (
          <span className="font-medium text-red-600">Sold out</span>
        ) : (
          <span className="text-slate-500">{event.tickets_available} left</span>
        )}
      </div>
    </Link>
  )
}

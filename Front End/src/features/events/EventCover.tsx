import type { Event } from '@/api'
import { cn } from '@/lib/cn'
import { CATEGORY_LABELS, CATEGORY_TINTS } from './categories'

export function EventCover({ event, className }: { event: Pick<Event, 'image' | 'category' | 'title'>; className?: string }) {
  if (event.image) {
    return <img src={event.image} alt="" className={cn('h-full w-full object-cover', className)} loading="lazy" />
  }
  return (
    <div className={cn('flex h-full w-full items-center justify-center', CATEGORY_TINTS[event.category], className)}>
      <span className="text-sm font-medium">{CATEGORY_LABELS[event.category]}</span>
    </div>
  )
}

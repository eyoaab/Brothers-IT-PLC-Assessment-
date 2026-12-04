import type { Event } from '@/api'
import { Icon } from '@/components/ui/Icon'
import { cn } from '@/lib/cn'
import { CATEGORY_LABELS } from './categories'

/** Event image, or a quiet placeholder that names the category. */
export function EventCover({ event, className }: { event: Pick<Event, 'image' | 'category' | 'title'>; className?: string }) {
  if (event.image) {
    return <img src={event.image} alt="" className={cn('h-full w-full object-cover', className)} loading="lazy" />
  }
  return (
    <div className={cn('flex h-full w-full flex-col items-center justify-center gap-3 bg-surface-2', className)}>
      <span className="flex size-9 items-center justify-center rounded border border-line bg-surface text-accent">
        <Icon name="ticket" className="size-4" />
      </span>
      <span className="eyebrow">{CATEGORY_LABELS[event.category]}</span>
    </div>
  )
}

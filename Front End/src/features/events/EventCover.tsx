import type { Event } from '@/api'
import { cn } from '@/lib/cn'
import { CATEGORY_GRADIENTS, CATEGORY_LABELS } from './categories'

export function EventCover({ event, className }: { event: Pick<Event, 'image' | 'category' | 'title'>; className?: string }) {
  if (event.image) {
    return <img src={event.image} alt="" className={cn('h-full w-full object-cover', className)} loading="lazy" />
  }
  return (
    <div className={cn('flex h-full w-full items-end bg-gradient-to-br p-4', CATEGORY_GRADIENTS[event.category], className)}>
      <span className="text-xs font-medium tracking-wider text-slate-600/80 uppercase">{CATEGORY_LABELS[event.category]}</span>
    </div>
  )
}

import type { Event } from '@/api'
import { Icon } from '@/components/ui/Icon'
import { cn } from '@/lib/cn'
import { CATEGORY_GRADIENTS, CATEGORY_LABELS } from './categories'

export function EventCover({ event, className }: { event: Pick<Event, 'image' | 'category' | 'title'>; className?: string }) {
  if (event.image) {
    return <img src={event.image} alt="" className={cn('h-full w-full object-cover', className)} loading="lazy" />
  }
  return (
    <div className={cn('relative flex h-full w-full items-end overflow-hidden bg-gradient-to-br p-4', CATEGORY_GRADIENTS[event.category], className)}>
      <div aria-hidden="true" className="bg-dots absolute inset-0 [mask-image:linear-gradient(to_top_left,black,transparent_75%)]" />
      <div aria-hidden="true" className="absolute -top-10 -right-10 size-40 rounded-full bg-white/15 blur-2xl" />
      <Icon name="ticket" className="absolute top-1/2 right-6 size-20 -translate-y-1/2 -rotate-12 text-white/15" />
      <span className="relative rounded-full bg-white/20 px-2.5 py-1 text-[11px] font-semibold tracking-wider text-white uppercase ring-1 ring-white/30 backdrop-blur-sm">
        {CATEGORY_LABELS[event.category]}
      </span>
    </div>
  )
}

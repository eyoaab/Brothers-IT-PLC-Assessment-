import type { Event } from '@/api'
import { Icon } from '@/components/ui/Icon'
import { cn } from '@/lib/cn'
import { CATEGORY_META } from './categories'

/** Event image, or a navy cover tinted by category with the category's glyph. */
export function EventCover({ event, className }: { event: Pick<Event, 'image' | 'category' | 'title'>; className?: string }) {
  if (event.image) {
    return <img src={event.image} alt="" className={cn('h-full w-full object-cover', className)} loading="lazy" />
  }
  const meta = CATEGORY_META[event.category]
  return (
    <div
      className={cn('relative h-full w-full overflow-hidden bg-cover', className)}
      style={{
        backgroundImage: `radial-gradient(120% 90% at 100% 0%, color-mix(in oklab, ${meta.hue} 55%, transparent), transparent 62%), radial-gradient(90% 80% at 0% 100%, color-mix(in oklab, var(--chart-3) 45%, transparent), transparent 70%)`,
      }}
    >
      {/* Large faint glyph as artwork, plus soft rings for depth. */}
      <Icon name={meta.icon} className="absolute -right-4 -bottom-6 size-40 text-white/10" />
      <span className="absolute -top-16 -left-10 size-48 rounded-full border border-white/10" aria-hidden="true" />
      <span className="absolute -top-8 -left-2 size-32 rounded-full border border-white/10" aria-hidden="true" />
    </div>
  )
}

import type { EventCategory } from '@/api'
import type { IconGlyph } from '@/components/ui/Icon'

interface CategoryMeta {
  value: EventCategory
  label: string
  icon: IconGlyph
  /** Theme colour (CSS variable) that tints the cover of events without an image. */
  hue: string
}

export const CATEGORIES: CategoryMeta[] = [
  { value: 'concert', label: 'Concert', icon: 'music', hue: 'var(--chart-2)' },
  { value: 'conference', label: 'Conference', icon: 'presentation', hue: 'var(--chart-1)' },
  { value: 'workshop', label: 'Workshop', icon: 'lightbulb', hue: 'var(--dot-warn)' },
  { value: 'sports', label: 'Sports', icon: 'trophy', hue: 'var(--dot-good)' },
  { value: 'other', label: 'Other', icon: 'sparkles', hue: 'var(--dot-bad)' },
]

export const CATEGORY_META = Object.fromEntries(CATEGORIES.map((c) => [c.value, c])) as Record<EventCategory, CategoryMeta>

export const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label])) as Record<EventCategory, string>

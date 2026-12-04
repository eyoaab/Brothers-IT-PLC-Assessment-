import type { EventCategory } from '@/api'

export const CATEGORIES: Array<{ value: EventCategory; label: string }> = [
  { value: 'concert', label: 'Concert' },
  { value: 'conference', label: 'Conference' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'sports', label: 'Sports' },
  { value: 'other', label: 'Other' },
]

export const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label])) as Record<EventCategory, string>

/** Cover art for events without an image: one rich gradient per category, all in the brand family. */
export const CATEGORY_GRADIENTS: Record<EventCategory, string> = {
  concert: 'from-fuchsia-500 via-purple-600 to-brand-700',
  conference: 'from-sky-500 via-brand-500 to-brand-800',
  workshop: 'from-emerald-400 via-teal-500 to-brand-700',
  sports: 'from-amber-400 via-orange-500 to-rose-600',
  other: 'from-slate-500 via-brand-600 to-brand-900',
}

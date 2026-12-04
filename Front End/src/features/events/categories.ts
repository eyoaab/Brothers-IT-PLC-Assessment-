import type { EventCategory } from '@/api'

export const CATEGORIES: Array<{ value: EventCategory; label: string }> = [
  { value: 'concert', label: 'Concert' },
  { value: 'conference', label: 'Conference' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'sports', label: 'Sports' },
  { value: 'other', label: 'Other' },
]

export const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label])) as Record<EventCategory, string>

/** Quiet placeholder tint for events without a cover image. */
export const CATEGORY_TINTS: Record<EventCategory, string> = {
  concert: 'bg-rose-50 text-rose-700/70',
  conference: 'bg-sky-50 text-sky-700/70',
  workshop: 'bg-emerald-50 text-emerald-700/70',
  sports: 'bg-amber-50 text-amber-700/70',
  other: 'bg-slate-100 text-slate-500',
}

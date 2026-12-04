import type { EventCategory } from '@/api'

export const CATEGORIES: Array<{ value: EventCategory; label: string }> = [
  { value: 'concert', label: 'Concert' },
  { value: 'conference', label: 'Conference' },
  { value: 'workshop', label: 'Workshop' },
  { value: 'sports', label: 'Sports' },
  { value: 'other', label: 'Other' },
]

export const CATEGORY_LABELS = Object.fromEntries(CATEGORIES.map((c) => [c.value, c.label])) as Record<EventCategory, string>

/** Soft placeholder colours for events without a cover image. */
export const CATEGORY_GRADIENTS: Record<EventCategory, string> = {
  concert: 'from-rose-100 via-orange-50 to-amber-100',
  conference: 'from-sky-100 via-indigo-50 to-violet-100',
  workshop: 'from-emerald-100 via-teal-50 to-cyan-100',
  sports: 'from-lime-100 via-emerald-50 to-teal-100',
  other: 'from-slate-100 via-stone-50 to-slate-200',
}

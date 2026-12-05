import { useEffect, useId, useState, type ReactNode } from 'react'
import { Icon, type IconGlyph } from '@/components/ui/Icon'
import { Input, Select } from '@/components/ui/Field'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { formatDate } from '@/lib/format'
import { CATEGORIES } from './categories'

export type EventFilterKey = 'search' | 'category' | 'date_from' | 'date_to' | 'status'

interface Props {
  values: Record<EventFilterKey, string>
  onChange: (key: EventFilterKey, value: string) => void
  /** Clears every filter in one update. */
  onReset: () => void
  showStatus?: boolean
}

/** Visible label with a small glyph above a filter control. */
function FilterField({ label, icon, children }: { label: string; icon: IconGlyph; children: (id: string) => ReactNode }) {
  const id = useId()
  return (
    <div className="min-w-0 space-y-1.5">
      <label htmlFor={id} className="flex items-center gap-1.5 text-xs font-medium text-dim">
        <Icon name={icon} className="size-3.5" />
        {label}
      </label>
      {children(id)}
    </div>
  )
}

/** "12 Dec 2026 → 20 Dec 2026", "From 12 Dec 2026", "Until 20 Dec 2026". */
function rangeLabel(from: string, to: string) {
  // Read YYYY-MM-DD as local midnight: a bare date would be parsed as UTC and could show the day before.
  const day = (value: string) => formatDate(`${value}T00:00`)
  if (from && to) return `${day(from)} → ${day(to)}`
  if (from) return `From ${day(from)}`
  return `Until ${day(to)}`
}

export function EventFilters({ values, onChange, onReset, showStatus }: Props) {
  const [search, setSearch] = useState(values.search)
  const debounced = useDebouncedValue(search)

  useEffect(() => {
    if (debounced !== values.search) onChange('search', debounced)
  }, [debounced, values.search, onChange])

  const hasDates = Boolean(values.date_from || values.date_to)
  const active = Boolean(values.search || values.category || hasDates || values.status)

  const clear = () => {
    setSearch('')
    onReset()
  }

  return (
    <section aria-label="Filter events" className="rounded-2xl border border-line bg-surface p-4 sm:p-5">
      <div
        className={
          showStatus
            ? 'grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(4,minmax(0,1fr))]'
            : 'grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))]'
        }
      >
        <div className="sm:col-span-2 lg:col-span-1">
          <FilterField label="Search events" icon="search">
            {(id) => (
              <div className="relative">
                <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 size-4 text-dim" />
                <Input id={id} type="search" placeholder="Event title" value={search} onChange={(e) => setSearch(e.target.value)} className="pl-9" />
              </div>
            )}
          </FilterField>
        </div>
        <FilterField label="Category" icon="tag">
          {(id) => (
            <Select id={id} value={values.category} onChange={(e) => onChange('category', e.target.value)}>
              <option value="">All categories</option>
              {CATEGORIES.map((c) => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </Select>
          )}
        </FilterField>
        <FilterField label="Start date" icon="calendar-start">
          {(id) => (
            <Input
              id={id}
              type="date"
              title="Show events on or after this date"
              value={values.date_from}
              max={values.date_to || undefined}
              onChange={(e) => onChange('date_from', e.target.value)}
            />
          )}
        </FilterField>
        <FilterField label="End date" icon="calendar-end">
          {(id) => (
            <Input
              id={id}
              type="date"
              title="Show events on or before this date"
              value={values.date_to}
              min={values.date_from || undefined}
              onChange={(e) => onChange('date_to', e.target.value)}
            />
          )}
        </FilterField>
        {showStatus && (
          <FilterField label="Status" icon="sliders">
            {(id) => (
              <Select id={id} value={values.status} onChange={(e) => onChange('status', e.target.value)}>
                <option value="">Any status</option>
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="cancelled">Cancelled</option>
              </Select>
            )}
          </FilterField>
        )}
      </div>

      {active && (
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-line pt-3 text-sm">
          {hasDates && (
            <span className="inline-flex items-center gap-1.5 rounded-full bg-accent-soft px-3 py-1 text-xs font-medium text-accent">
              <Icon name="calendar" className="size-3.5" />
              {rangeLabel(values.date_from, values.date_to)}
            </span>
          )}
          <button
            type="button"
            onClick={clear}
            className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2 py-1 text-xs font-medium text-dim transition-colors hover:bg-muted hover:text-ink"
          >
            <Icon name="reset" className="size-3.5" />
            Clear filters
          </button>
        </div>
      )}
    </section>
  )
}

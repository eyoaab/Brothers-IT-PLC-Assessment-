import { useEffect, useState } from 'react'
import { Icon } from '@/components/ui/Icon'
import { Input, Select } from '@/components/ui/Field'
import { useDebouncedValue } from '@/hooks/useDebouncedValue'
import { CATEGORIES } from './categories'

export type EventFilterKey = 'search' | 'category' | 'date_from' | 'date_to' | 'status'

interface Props {
  values: Record<EventFilterKey, string>
  onChange: (key: EventFilterKey, value: string) => void
  showStatus?: boolean
}

export function EventFilters({ values, onChange, showStatus }: Props) {
  const [search, setSearch] = useState(values.search)
  const debounced = useDebouncedValue(search)

  useEffect(() => {
    if (debounced !== values.search) onChange('search', debounced)
  }, [debounced, values.search, onChange])

  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-[minmax(0,1fr)_10rem_9.5rem_9.5rem_auto]">
      <div className="relative sm:col-span-2 lg:col-span-1">
        <Icon name="search" className="pointer-events-none absolute top-2.5 left-3 size-4.5 text-slate-400" />
        <Input
          type="search"
          aria-label="Search events by title"
          placeholder="Search events"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          className="pl-9"
        />
      </div>
      <Select aria-label="Category" value={values.category} onChange={(e) => onChange('category', e.target.value)}>
        <option value="">All categories</option>
        {CATEGORIES.map((c) => (
          <option key={c.value} value={c.value}>
            {c.label}
          </option>
        ))}
      </Select>
      <Input type="date" aria-label="From date" value={values.date_from} onChange={(e) => onChange('date_from', e.target.value)} />
      <Input type="date" aria-label="To date" value={values.date_to} onChange={(e) => onChange('date_to', e.target.value)} />
      {showStatus ? (
        <Select aria-label="Status" value={values.status} onChange={(e) => onChange('status', e.target.value)}>
          <option value="">Any status</option>
          <option value="draft">Draft</option>
          <option value="published">Published</option>
          <option value="cancelled">Cancelled</option>
        </Select>
      ) : (
        <span className="hidden lg:block" />
      )}
    </div>
  )
}

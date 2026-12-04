import type { Page } from '@/api'
import { Button } from './Button'
import { Icon } from './Icon'

/** Pager for any paginated API list. */
export function Pagination({ data, onPageChange }: { data: Pick<Page<unknown>, 'count' | 'page' | 'total_pages' | 'page_size'>; onPageChange: (page: number) => void }) {
  if (data.total_pages <= 1) return null
  const first = (data.page - 1) * data.page_size + 1
  const last = Math.min(data.page * data.page_size, data.count)
  return (
    <nav aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-slate-100 px-5 py-3 text-sm">
      <p className="text-slate-500">
        <span className="font-medium text-slate-700">{first}</span>–<span className="font-medium text-slate-700">{last}</span> of{' '}
        <span className="font-medium text-slate-700">{data.count}</span>
      </p>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" disabled={data.page <= 1} onClick={() => onPageChange(data.page - 1)} aria-label="Previous page">
          <Icon name="chevron-left" className="size-4" />
        </Button>
        <span className="text-slate-500">
          Page {data.page} of {data.total_pages}
        </span>
        <Button variant="secondary" size="sm" disabled={data.page >= data.total_pages} onClick={() => onPageChange(data.page + 1)} aria-label="Next page">
          <Icon name="chevron-right" className="size-4" />
        </Button>
      </div>
    </nav>
  )
}

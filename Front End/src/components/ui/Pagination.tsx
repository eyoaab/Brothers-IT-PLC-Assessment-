import { useRef } from 'react'
import type { Page } from '@/api'
import { cn } from '@/lib/cn'
import { pageWindow } from '@/lib/pages'
import { Button } from './Button'
import { Icon } from './Icon'

type PageInfo = Pick<Page<unknown>, 'count' | 'page' | 'total_pages' | 'page_size'>

/** Pager for any paginated API list: range summary, numbered pages, previous/next. */
export function Pagination({ data, onPageChange }: { data: PageInfo; onPageChange: (page: number) => void }) {
  const ref = useRef<HTMLElement>(null)
  if (data.total_pages <= 1) return null

  const first = (data.page - 1) * data.page_size + 1
  const last = Math.min(data.page * data.page_size, data.count)

  const go = (page: number) => {
    if (page === data.page || page < 1 || page > data.total_pages) return
    onPageChange(page)
    // Bring the top of the list back into view if the user scrolled past it.
    const list = ref.current?.parentElement
    if (list && list.getBoundingClientRect().top < 0) list.scrollIntoView?.({ behavior: 'smooth', block: 'start' })
  }

  return (
    <nav ref={ref} aria-label="Pagination" className="flex items-center justify-between gap-3 border-t border-line px-5 py-3 text-sm">
      <p className="text-dim">
        <span className="font-medium text-ink tabular-nums">
          {first}–{last}
        </span>{' '}
        of <span className="font-medium text-ink tabular-nums">{data.count}</span>
      </p>
      <div className="flex items-center gap-1">
        <Button variant="ghost" size="sm" disabled={data.page <= 1} onClick={() => go(data.page - 1)} aria-label="Previous page" className="px-2">
          <Icon name="chevron-left" className="size-4" />
        </Button>
        <ol className="hidden items-center gap-1 sm:flex">
          {pageWindow(data.page, data.total_pages).map((page, i) =>
            page === null ? (
              <li key={`gap-${i}`} aria-hidden="true" className="w-6 text-center text-dim">
                …
              </li>
            ) : (
              <li key={page}>
                <button
                  type="button"
                  onClick={() => go(page)}
                  aria-label={`Page ${page}`}
                  aria-current={page === data.page ? 'page' : undefined}
                  className={cn(
                    'h-8 min-w-8 rounded px-2 tabular-nums transition-colors',
                    page === data.page ? 'bg-muted font-medium text-ink' : 'text-dim hover:bg-muted hover:text-ink',
                  )}
                >
                  {page}
                </button>
              </li>
            ),
          )}
        </ol>
        <span className="px-1 text-dim tabular-nums sm:hidden">
          {data.page} / {data.total_pages}
        </span>
        <Button variant="ghost" size="sm" disabled={data.page >= data.total_pages} onClick={() => go(data.page + 1)} aria-label="Next page" className="px-2">
          <Icon name="chevron-right" className="size-4" />
        </Button>
      </div>
    </nav>
  )
}

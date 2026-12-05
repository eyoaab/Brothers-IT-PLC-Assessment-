import type { ReactNode } from 'react'
import { cn } from '@/lib/cn'

export interface Column<T> {
  header: string
  cell: (row: T) => ReactNode
  className?: string
  /** Right-align (numbers, money, actions). */
  align?: 'right'
  /** Hide below the md breakpoint to keep small screens readable. */
  hideOnMobile?: boolean
  /** Let long content wrap; cells stay on one line by default and the table scrolls. */
  wrap?: boolean
}

interface TableProps<T> {
  columns: Column<T>[]
  rows: T[]
  rowKey: (row: T) => string | number
  onRowClick?: (row: T) => void
  caption?: string
}

export function Table<T>({ columns, rows, rowKey, onRowClick, caption }: TableProps<T>) {
  return (
    <div className="overflow-x-auto">
      <table className="w-full text-left text-sm">
        {caption && <caption className="sr-only">{caption}</caption>}
        <thead>
          <tr className="border-b border-line">
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={cn(
                  'eyebrow px-4 py-2.5 whitespace-nowrap first:pl-5 last:pr-5',
                  column.align === 'right' && 'text-right',
                  column.hideOnMobile && 'hidden md:table-cell',
                  column.className,
                )}
              >
                {column.header}
              </th>
            ))}
          </tr>
        </thead>
        {/* Striped rows instead of dividers. */}
        <tbody className="[&>tr:nth-child(even)]:bg-surface-2">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn('text-ink transition-colors', onRowClick && 'cursor-pointer hover:!bg-muted')}
            >
              {columns.map((column) => (
                <td
                  key={column.header}
                  className={cn(
                    'px-4 py-3 align-middle first:pl-5 last:pr-5',
                    !column.wrap && 'whitespace-nowrap',
                    column.align === 'right' && 'text-right whitespace-nowrap',
                    column.hideOnMobile && 'hidden md:table-cell',
                    column.className,
                  )}
                >
                  {column.cell(row)}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}

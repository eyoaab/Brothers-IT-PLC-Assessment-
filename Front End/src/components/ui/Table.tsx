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
          <tr className="border-b border-slate-100 bg-slate-50/70 text-[11px] font-semibold tracking-wider text-slate-500 uppercase">
            {columns.map((column) => (
              <th
                key={column.header}
                scope="col"
                className={cn(
                  'px-5 py-3 font-semibold whitespace-nowrap',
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
        <tbody className="divide-y divide-slate-100">
          {rows.map((row) => (
            <tr
              key={rowKey(row)}
              onClick={onRowClick ? () => onRowClick(row) : undefined}
              className={cn('text-slate-700', 'transition-colors', onRowClick && 'cursor-pointer hover:bg-brand-50/50')}
            >
              {columns.map((column) => (
                <td
                  key={column.header}
                  className={cn(
                    'px-5 py-3.5 align-middle [&_.font-mono]:whitespace-nowrap',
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

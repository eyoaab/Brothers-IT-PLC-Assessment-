import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ApiError } from '@/api/errors'
import { ErrorState, PageLoader } from './States'

/** Renders loading and error states of a query, then its data. */
export function QueryView<T>({ query, children, loadingLabel }: {
  query: UseQueryResult<T>
  children: (data: T) => ReactNode
  loadingLabel?: string
}) {
  if (query.isPending) return <PageLoader label={loadingLabel} />
  // A vanished page is being corrected by usePageRecovery; keep showing the loader.
  if (query.isError && query.error instanceof ApiError && query.error.code === 'invalid_page') return <PageLoader label={loadingLabel} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <>{children(query.data)}</>
}

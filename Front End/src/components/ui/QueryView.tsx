import type { UseQueryResult } from '@tanstack/react-query'
import type { ReactNode } from 'react'
import { ErrorState, PageLoader } from './States'

/** Renders loading and error states of a query, then its data. */
export function QueryView<T>({ query, children, loadingLabel }: {
  query: UseQueryResult<T>
  children: (data: T) => ReactNode
  loadingLabel?: string
}) {
  if (query.isPending) return <PageLoader label={loadingLabel} />
  if (query.isError) return <ErrorState error={query.error} onRetry={() => void query.refetch()} />
  return <>{children(query.data)}</>
}

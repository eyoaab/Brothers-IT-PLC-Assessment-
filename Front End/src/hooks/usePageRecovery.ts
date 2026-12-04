import { useEffect } from 'react'
import { ApiError } from '@/api/errors'

/**
 * When the current page stops existing (e.g. the last row of the last page was
 * approved, deleted or withdrawn), the API answers 404 `invalid_page` with the
 * real page count. Move to the new last page instead of showing an error.
 */
export function usePageRecovery(error: unknown, page: number, setPage: (page: number) => void) {
  useEffect(() => {
    if (!(error instanceof ApiError) || error.code !== 'invalid_page' || page <= 1) return
    const totalPages = Number(error.details.total_pages)
    setPage(Number.isInteger(totalPages) && totalPages >= 1 ? Math.min(totalPages, page - 1) : 1)
  }, [error, page, setPage])
}

/** True while usePageRecovery is about to move away from a page that no longer exists. */
export function isRecoveringPage(error: unknown, page: number) {
  return error instanceof ApiError && error.code === 'invalid_page' && page > 1
}

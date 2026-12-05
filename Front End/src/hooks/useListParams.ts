import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'

/**
 * List state (page, search, filters) kept in the URL, so lists survive a
 * reload, can be shared, and work with the back button. Changing any filter
 * resets the page to 1.
 */
export function useListParams<K extends string>(keys: readonly K[]) {
  const [params, setParams] = useSearchParams()

  const keyList = keys.join(',')
  const values = useMemo(() => {
    const result = {} as Record<K, string>
    for (const key of keyList.split(',') as K[]) result[key] = params.get(key) ?? ''
    return result
  }, [params, keyList])

  const page = Math.max(1, Number(params.get('page')) || 1)

  const setFilter = useCallback(
    (key: K, value: string) =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          if (value) next.set(key, value)
          else next.delete(key)
          next.delete('page')
          return next
        },
        { replace: true },
      ),
    [setParams],
  )

  // One update for all keys: React Router does not chain several functional
  // updates made in the same tick, so clearing key by key would keep all but the last.
  const resetFilters = useCallback(
    () =>
      setParams(
        (current) => {
          const next = new URLSearchParams(current)
          for (const key of [...keyList.split(','), 'page']) next.delete(key)
          return next
        },
        { replace: true },
      ),
    [setParams, keyList],
  )

  const setPage = useCallback(
    (value: number) =>
      setParams((current) => {
        const next = new URLSearchParams(current)
        if (value > 1) next.set('page', String(value))
        else next.delete('page')
        return next
      }),
    [setParams],
  )

  return { values, page, setFilter, resetFilters, setPage }
}

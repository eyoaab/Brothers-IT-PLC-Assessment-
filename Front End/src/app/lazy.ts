import { lazy, type ComponentType } from 'react'

/** React.lazy for named exports, so each screen is its own chunk. */
export function lazyNamed<M extends Record<string, unknown>, K extends keyof M>(loader: () => Promise<M>, name: K) {
  return lazy(async () => ({ default: (await loader())[name] as ComponentType }))
}

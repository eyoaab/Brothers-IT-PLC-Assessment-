import { describe, expect, it } from 'vitest'
import { pageWindow } from './pages'

describe('pageWindow', () => {
  it('lists every page when there are only a few', () => {
    expect(pageWindow(1, 1)).toEqual([1])
    expect(pageWindow(2, 4)).toEqual([1, 2, 3, 4])
  })

  it('keeps first, last and the pages around the current one, with gaps', () => {
    expect(pageWindow(6, 20)).toEqual([1, null, 5, 6, 7, null, 20])
    expect(pageWindow(1, 20)).toEqual([1, 2, null, 20])
    expect(pageWindow(20, 20)).toEqual([1, null, 19, 20])
  })

  it('shows a single hidden page instead of a gap', () => {
    expect(pageWindow(4, 7)).toEqual([1, 2, 3, 4, 5, 6, 7])
  })
})

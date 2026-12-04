/**
 * Page numbers to show in a pager: always the first and last page, a window
 * around the current one, and `null` where a gap ("…") goes.
 * pageWindow(6, 20) → [1, null, 5, 6, 7, null, 20]
 */
export function pageWindow(current: number, total: number, around = 1): Array<number | null> {
  const pages: Array<number | null> = []
  for (let page = 1; page <= total; page += 1) {
    const edge = page === 1 || page === total
    const near = Math.abs(page - current) <= around
    if (edge || near) pages.push(page)
    else if (pages.at(-1) !== null) pages.push(null)
  }
  // A gap hiding a single page shows that page instead of "…".
  return pages.map((page, i) => {
    const before = pages[i - 1]
    const after = pages[i + 1]
    return page === null && typeof before === 'number' && typeof after === 'number' && after - before === 2 ? before + 1 : page
  })
}

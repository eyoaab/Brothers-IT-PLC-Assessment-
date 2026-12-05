import { useId } from 'react'
import { cn } from '@/lib/cn'

/**
 * Small SVG charts for the navy panels. No chart library: the dashboard only
 * needs filled trend lines. Figures come from the API; the charts only draw them.
 */

export interface ChartSeries {
  label: string
  /** A CSS colour, normally a chart token such as `var(--chart-1)`. */
  color: string
  values: number[]
}

const WIDTH = 600

/** Smooth path through the points (Catmull-Rom converted to cubic Béziers). */
function curve(points: Array<[number, number]>): string {
  if (points.length === 0) return ''
  const [first] = points
  let d = `M${first![0]},${first![1]}`
  for (let i = 0; i < points.length - 1; i++) {
    const p0 = points[Math.max(0, i - 1)]!
    const p1 = points[i]!
    const p2 = points[i + 1]!
    const p3 = points[Math.min(points.length - 1, i + 2)]!
    const c1: [number, number] = [p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6]
    const c2: [number, number] = [p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6]
    d += ` C${c1[0]},${c1[1]} ${c2[0]},${c2[1]} ${p2[0]},${p2[1]}`
  }
  return d
}

function toPoints(values: number[], max: number, height: number): Array<[number, number]> {
  const step = values.length > 1 ? WIDTH / (values.length - 1) : WIDTH
  const top = 6 // keep the peak's stroke inside the box
  return values.map((value, i) => [i * step, height - (max > 0 ? (value / max) * (height - top) : 0)])
}

/**
 * Stacked area chart: each series sits on top of the ones before it, so the
 * top line is the total. `labels` are shown under the chart (some are skipped
 * on narrow screens).
 */
export function AreaChart({
  series,
  labels,
  height = 160,
  title,
  formatValue = String,
  className,
}: {
  series: ChartSeries[]
  labels: string[]
  height?: number
  title: string
  formatValue?: (value: number) => string
  className?: string
}) {
  const id = useId()
  const stacks = series.map((_, s) => labels.map((__, i) => series.slice(0, s + 1).reduce((sum, item) => sum + (item.values[i] ?? 0), 0)))
  const max = Math.max(0, ...(stacks.at(-1) ?? []))
  const empty = max === 0

  return (
    <figure className={cn('relative', className)}>
      <svg viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none" className="block w-full" style={{ height }} role="img" aria-label={title}>
        <defs>
          {series.map((item, s) => (
            <linearGradient key={item.label} id={`${id}-${s}`} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={item.color} stopOpacity={0.55} />
              <stop offset="100%" stopColor={item.color} stopOpacity={0.04} />
            </linearGradient>
          ))}
        </defs>
        {/* Draw the total first so lower layers sit on top of it. */}
        {[...stacks.keys()].reverse().map((s) => {
          const line = curve(toPoints(stacks[s]!, max, height))
          return (
            <g key={series[s]!.label}>
              <path d={`${line} L${WIDTH},${height} L0,${height} Z`} fill={`url(#${id}-${s})`} />
              <path d={line} fill="none" stroke={series[s]!.color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
            </g>
          )
        })}
      </svg>
      {empty && <p className="absolute inset-x-0 top-1/3 text-center text-sm text-panel-dim">No sales in this period yet</p>}
      <div className="mt-3 flex justify-between text-xs text-panel-dim" aria-hidden="true">
        {labels.map((label, i) => (
          <span key={`${label}-${i}`} className={cn(i % 2 === 1 && 'hidden sm:inline')}>
            {label}
          </span>
        ))}
      </div>
      <table className="sr-only">
        <caption>{title}</caption>
        <thead>
          <tr>
            <th scope="col">Period</th>
            {series.map((item) => (
              <th key={item.label} scope="col">
                {item.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {labels.map((label, i) => (
            <tr key={`${label}-${i}`}>
              <th scope="row">{label}</th>
              {series.map((item) => (
                <td key={item.label}>{formatValue(item.values[i] ?? 0)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </figure>
  )
}

/** A tiny filled trend line for a row of figures. Decorative: the row shows the number. */
export function Sparkline({ values, color, className }: { values: number[]; color: string; className?: string }) {
  const id = useId()
  const height = 40
  const max = Math.max(0, ...values)
  const line = curve(toPoints(values, max, height))
  return (
    <svg viewBox={`0 0 ${WIDTH} ${height}`} preserveAspectRatio="none" className={cn('block h-10 w-full', className)} aria-hidden="true">
      <defs>
        <linearGradient id={id} x1="0" x2="0" y1="0" y2="1">
          <stop offset="0%" stopColor={color} stopOpacity={0.5} />
          <stop offset="100%" stopColor={color} stopOpacity={0} />
        </linearGradient>
      </defs>
      <path d={`${line} L${WIDTH},${height} L0,${height} Z`} fill={`url(#${id})`} />
      <path d={line} fill="none" stroke={color} strokeWidth={2} vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

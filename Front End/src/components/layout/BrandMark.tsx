import { useId } from 'react'
import { cn } from '@/lib/cn'

/**
 * Brand mark: a tilted ticket with side notches, a perforated tear line and a
 * spark on the stub, on an orange gradient tile. Same drawing as public/favicon.svg.
 */
export function BrandMark({ className }: { className?: string }) {
  const id = useId()
  return (
    <svg viewBox="0 0 32 32" aria-hidden="true" className={cn('size-7 shrink-0', className)}>
      <defs>
        <linearGradient id={`${id}bg`} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#ffbe4d" />
          <stop offset="1" stopColor="#ff8400" />
        </linearGradient>
        <linearGradient id={`${id}shine`} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff" stopOpacity=".28" />
          <stop offset=".5" stopColor="#fff" stopOpacity="0" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="8" fill={`url(#${id}bg)`} />
      <rect width="32" height="32" rx="8" fill={`url(#${id}shine)`} />
      <g transform="rotate(-14 16 16)">
        <path
          d="M8 10h16a2 2 0 0 1 2 2v1.5a2.5 2.5 0 0 0 0 5V20a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2v-1.5a2.5 2.5 0 0 0 0-5V12a2 2 0 0 1 2-2z"
          fill="#1a1a1a"
        />
        <path d="M19.5 11.6v8.8" stroke="#ffa116" strokeWidth="1.4" strokeLinecap="round" strokeDasharray="0.1 2.3" />
        <path d="M12.6 12.6l.95 2.45 2.45.95-2.45.95-.95 2.45-.95-2.45-2.45-.95 2.45-.95z" fill="#ffb02e" />
      </g>
    </svg>
  )
}

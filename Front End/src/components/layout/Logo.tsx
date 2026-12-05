import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { BrandMark } from './BrandMark'

/** Brand mark + two-tone wordmark. The mark tilts a little further on hover. */
export function Logo({ alwaysShowName = false }: { alwaysShowName?: boolean }) {
  return (
    <Link to="/" className="group flex shrink-0 items-center gap-2" aria-label="Brothers Tickets home">
      <BrandMark className="transition-transform duration-200 group-hover:-rotate-6" />
      <span className={cn('text-[16px] leading-none tracking-tight whitespace-nowrap', alwaysShowName ? 'inline' : 'hidden sm:inline')}>
        <span className="font-bold text-ink">Brothers</span>
        <span className="font-semibold text-accent">Tickets</span>
      </span>
    </Link>
  )
}

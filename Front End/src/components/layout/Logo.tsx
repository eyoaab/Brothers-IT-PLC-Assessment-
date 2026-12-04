import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Icon } from '../ui/Icon'

/** Brand mark: a ticket stub in a gradient tile. `inverse` is for dark surfaces. */
export function Logo({ inverse = false }: { inverse?: boolean }) {
  return (
    <Link to="/" className={cn('flex items-center gap-2.5 font-bold tracking-tight', inverse ? 'text-white' : 'text-slate-900')}>
      <span
        className={cn(
          'flex size-8 items-center justify-center rounded-lg bg-gradient-to-br from-brand-500 to-brand-700 text-white shadow-sm',
          inverse ? 'ring-1 ring-white/20' : 'shadow-brand-600/30',
        )}
      >
<Icon name="ticket" className="size-4.5" />
      </span>
      <span className="text-[15px]">
        Brothers <span className={inverse ? 'text-brand-300' : 'text-brand-600'}>Tickets</span>
      </span>
    </Link>
  )
}

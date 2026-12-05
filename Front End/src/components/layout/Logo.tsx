import { Link } from 'react-router-dom'
import { cn } from '@/lib/cn'
import { Icon } from '../ui/Icon'

/** Wordmark: ticket glyph + tracked uppercase name. `onPanel` for the navy sidebar. */
export function Logo({ onPanel = false }: { onPanel?: boolean }) {
  return (
    <Link to="/" className={cn('flex items-center gap-2.5', onPanel ? 'text-panel-fg' : 'text-ink')} aria-label="Brothers Tickets home">
      <Icon name="ticket" className={cn('size-5', onPanel ? 'text-highlight' : 'text-accent')} />
      <span className="text-sm font-semibold tracking-[0.16em] whitespace-nowrap uppercase">
        Brothers<span className={cn('hidden font-normal sm:inline', onPanel ? 'text-panel-dim' : 'text-dim')}> Tickets</span>
      </span>
    </Link>
  )
}

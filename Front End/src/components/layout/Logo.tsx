import { Link } from 'react-router-dom'
import { Icon } from '../ui/Icon'

/** Wordmark: accent ticket glyph + tracked uppercase name. */
export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2.5 text-ink" aria-label="Brothers Tickets home">
      <Icon name="ticket" className="size-5 text-accent" />
      <span className="text-sm font-semibold tracking-[0.14em] uppercase">
        Brothers<span className="hidden text-dim sm:inline"> Tickets</span>
      </span>
    </Link>
  )
}

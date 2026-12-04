import { Link } from 'react-router-dom'
import { Icon } from '../ui/Icon'

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight text-slate-900">
      <span className="flex size-7 items-center justify-center rounded-md bg-brand-600 text-white">
        <Icon name="ticket" className="size-4" />
      </span>
      Brothers Tickets
    </Link>
  )
}

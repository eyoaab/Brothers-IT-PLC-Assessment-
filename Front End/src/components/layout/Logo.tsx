import { Link } from 'react-router-dom'

export function Logo() {
  return (
    <Link to="/" className="flex items-center gap-2 font-semibold tracking-tight text-slate-900">
      <span className="flex size-7 items-center justify-center rounded-lg bg-slate-900 text-xs font-bold text-white">BT</span>
      <span>Brothers Tickets</span>
    </Link>
  )
}

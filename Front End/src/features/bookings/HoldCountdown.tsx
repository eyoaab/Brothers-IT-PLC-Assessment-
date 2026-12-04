import { useNow } from '@/hooks/useNow'

/** Time left on a pending booking's ticket hold (the server enforces the real expiry). */
export function HoldCountdown({ expiresAt }: { expiresAt: string }) {
  const now = useNow()
  const left = Math.max(0, new Date(expiresAt).getTime() - now)
  const minutes = Math.floor(left / 60000)
  const seconds = Math.floor((left % 60000) / 1000)
  if (left === 0) return <span className="font-medium text-red-600">Hold expired</span>
  return (
    <span className="font-medium tabular-nums">
      {minutes}:{String(seconds).padStart(2, '0')}
    </span>
  )
}

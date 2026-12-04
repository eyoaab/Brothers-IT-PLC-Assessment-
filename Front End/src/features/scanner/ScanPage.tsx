import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useRef, useState, type FormEvent } from 'react'
import { queryKeys, staffEventsApi, ticketsApi } from '@/api'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { Input } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { formatTime } from '@/lib/format'
import { cameraScanningSupported } from './camera'
import { CameraScanner } from './CameraScanner'
import { ValidationResult, type ScanOutcome } from './ValidationResult'

/** Door check-in: scan with the camera, a handheld scanner, or type the ticket number. */
export function ScanPage() {
  const queryClient = useQueryClient()
  const inputRef = useRef<HTMLInputElement>(null)
  const [code, setCode] = useState('')
  const [camera, setCamera] = useState(false)
  const [history, setHistory] = useState<ScanOutcome[]>([])
  const events = useQuery({ queryKey: queryKeys.scanner.events, queryFn: staffEventsApi.scanner })

  const validate = useMutation({
    mutationFn: ticketsApi.validate,
    onSettled: (result, error, scanned) => {
      const outcome: ScanOutcome = result ? { kind: 'valid', code: scanned, result } : { kind: 'invalid', code: scanned, error }
      setHistory((current) => [outcome, ...current].slice(0, 10))
      queryClient.invalidateQueries({ queryKey: ['check-ins'] })
      queryClient.invalidateQueries({ queryKey: queryKeys.dashboard })
      setCode('')
      inputRef.current?.focus()
    },
  })

  const submit = (event: FormEvent) => {
    event.preventDefault()
    const value = code.trim()
    if (value && !validate.isPending) validate.mutate(value)
  }

  const latest = history[0]
  return (
    <div>
      <PageHeader
        title="Scan tickets"
        description={
          events.data ? (
            <span className="flex flex-wrap items-center gap-1.5">
              Assigned:
              {events.data.results.length === 0 ? ' no events' : events.data.results.map((e) => <Badge key={e.id}>{e.title}</Badge>)}
            </span>
          ) : undefined
        }
      />
      <div className="grid gap-6 lg:grid-cols-2">
        <div className="space-y-4">
          <Card>
            <CardBody className="space-y-4">
              <form onSubmit={submit} className="flex gap-2">
                <Input
                  ref={inputRef}
                  autoFocus
                  aria-label="Ticket code"
                  placeholder="Scan or type the QR code or ticket number"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  autoComplete="off"
                  className="font-mono"
                />
                <Button type="submit" loading={validate.isPending} disabled={!code.trim()}>
                  Check
                </Button>
              </form>
              {cameraScanningSupported() ? (
                <Button variant="secondary" block onClick={() => setCamera((v) => !v)}>
                  <Icon name="camera" />
                  {camera ? 'Stop camera' : 'Scan with camera'}
                </Button>
              ) : (
                <p className="text-xs text-slate-500">Camera scanning needs a browser with QR detection (Chrome or Edge on Android/desktop). Handheld scanners work everywhere.</p>
              )}
              {camera && <CameraScanner paused={validate.isPending} onDetect={(value) => validate.mutate(value)} />}
            </CardBody>
          </Card>
          {latest && <ValidationResult outcome={latest} />}
        </div>
        <Card className="self-start">
          <CardHeader title="Recent scans" description="This session only. Full records are under Attendance." />
          {history.length === 0 ? (
            <p className="px-5 py-8 text-center text-sm text-slate-500">No scans yet.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {history.map((outcome, index) => (
                <li key={index} className="flex items-center justify-between gap-3 px-5 py-3 text-sm">
                  <span className="flex min-w-0 items-center gap-2">
                    <Icon name={outcome.kind === 'valid' ? 'check-circle' : 'x-circle'} className={outcome.kind === 'valid' ? 'size-4 text-emerald-600' : 'size-4 text-red-600'} />
                    <span className="truncate font-mono text-xs">{outcome.kind === 'valid' ? outcome.result.ticket.ticket_number : outcome.code}</span>
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">
                    {outcome.kind === 'valid' ? formatTime(outcome.result.checked_in_at) : 'Refused'}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}

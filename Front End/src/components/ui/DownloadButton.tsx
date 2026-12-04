import { useState } from 'react'
import { errorMessage } from '@/api/errors'
import { Button } from './Button'
import { Icon } from './Icon'
import { useToast } from './toastContext'

/** Button for authenticated downloads (CSV/PDF) with its own busy and error state. */
export function DownloadButton({ label, onDownload }: { label: string; onDownload: () => Promise<void> }) {
  const [busy, setBusy] = useState(false)
  const notify = useToast()
  return (
    <Button
      variant="secondary"
      size="sm"
      loading={busy}
      onClick={async () => {
        setBusy(true)
        try {
          await onDownload()
        } catch (error) {
          notify(errorMessage(error), 'error')
        } finally {
          setBusy(false)
        }
      }}
    >
      {!busy && <Icon name="download" className="size-4" />}
      {label}
    </Button>
  )
}

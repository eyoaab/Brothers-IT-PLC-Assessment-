import { useState } from 'react'
import { Button } from './Button'
import { Dialog } from './Dialog'
import { TextAreaField } from './Field'
import { MutationError } from './States'

export type Decision = 'approve' | 'reject'

interface Props {
  decision: Decision
  title: string
  description?: string
  pending: boolean
  error: unknown
  onConfirm: (notes: string) => void
  onClose: () => void
}

/** Approve/reject confirmation with optional notes (organizers, payouts). */
export function ReviewDialog({ decision, title, description, pending, error, onConfirm, onClose }: Props) {
  const [notes, setNotes] = useState('')
  return (
    <Dialog
      open
      onClose={onClose}
      title={title}
      icon={decision === 'approve' ? 'check-circle' : 'x-circle'}
      tone={decision === 'approve' ? 'success' : 'danger'}
      description={description}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button variant={decision === 'approve' ? 'success' : 'danger'} loading={pending} onClick={() => onConfirm(notes)}>
            {decision === 'approve' ? 'Approve' : 'Reject'}
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <MutationError error={error} />
        <TextAreaField label="Notes" hint="Optional. The requester sees these notes." rows={3} value={notes} onChange={(e) => setNotes(e.target.value)} />
      </div>
    </Dialog>
  )
}

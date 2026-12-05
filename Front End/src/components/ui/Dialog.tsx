import { useEffect, useRef, type ReactNode } from 'react'
import { Icon, IconChip, type ChipTone, type IconGlyph } from './Icon'

interface DialogProps {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  children?: ReactNode
  footer?: ReactNode
  /** Glyph shown in a coloured chip beside the title. */
  icon?: IconGlyph
  /** `danger` for destructive confirmations, `success` for approvals. */
  tone?: Extract<ChipTone, 'accent' | 'danger' | 'success' | 'warning'>
}

/** Accessible modal built on the native <dialog> element (focus trap and Esc for free). */
export function Dialog({ open, onClose, title, description, children, footer, icon, tone = 'accent' }: DialogProps) {
  const ref = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) {
      // Environments without showModal (older browsers, jsdom) still get a visible dialog.
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
    if (!open && dialog.open) dialog.close?.()
  }, [open])

  if (!open) return null
  return (
    <dialog
      ref={ref}
      open={typeof HTMLDialogElement === 'undefined' ? true : undefined}
      onClose={onClose}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
      // A click on the backdrop (the dialog element itself, outside the panel) closes it.
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
      aria-labelledby="dialog-title"
      className="dialog m-auto w-[calc(100%-2rem)] max-w-lg overflow-hidden rounded-3xl border border-line bg-surface p-0 text-ink shadow-2xl shadow-panel/30"
    >
      <div className="relative px-6 pt-6 pb-4">
        <div className="flex items-start gap-4 pr-8">
          {icon && <IconChip name={icon} tone={tone} size="lg" />}
          <div className="min-w-0 pt-0.5">
            <h2 id="dialog-title" className="text-lg leading-snug font-semibold">
              {title}
            </h2>
            {description && <p className="mt-1.5 text-sm leading-6 text-dim">{description}</p>}
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="absolute top-4 right-4 flex size-8 items-center justify-center rounded-full text-dim transition-colors hover:bg-muted hover:text-ink"
          aria-label="Close"
        >
          <Icon name="close" className="size-4.5" />
        </button>
      </div>
      {children && <div className="max-h-[65vh] overflow-y-auto px-6 pb-5">{children}</div>}
      {footer && <div className="flex flex-wrap justify-end gap-2 border-t border-line bg-surface-2 px-6 py-4">{footer}</div>}
    </dialog>
  )
}

import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { eventsApi, queryKeys, type EventDetail, type TicketTypeRow } from '@/api'
import { Button } from '@/components/ui/Button'
import { Dialog } from '@/components/ui/Dialog'
import { TextAreaField, TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/States'
import { useToast } from '@/components/ui/toastContext'
import { applyServerErrors } from '@/lib/forms'
import { fromLocalInput, toLocalInput } from '@/lib/format'

const schema = z
  .object({
    name: z.string().min(1, 'Name the ticket type.').max(100),
    description: z.string().max(255),
    price: z.string().regex(/^\d{1,10}(\.\d{1,2})?$/, 'Enter a price like 250 or 250.50.'),
    quantity_total: z.coerce.number<string>().int('Whole tickets only.').min(1, 'At least 1 ticket.'),
    max_per_purchase: z.coerce.number<string>().int().min(1, 'At least 1.').max(100),
    sale_start_at: z.string().min(1, 'When do sales open?'),
    sale_end_at: z.string().min(1, 'When do sales close?'),
  })
  .refine((v) => new Date(v.sale_end_at) > new Date(v.sale_start_at), { path: ['sale_end_at'], message: 'Sales must close after they open.' })
type Input = z.input<typeof schema>
type Output = z.output<typeof schema>
const FIELDS = ['name', 'description', 'price', 'quantity_total', 'max_per_purchase', 'sale_start_at', 'sale_end_at'] as const

interface Props {
  event: EventDetail
  ticketType?: TicketTypeRow
  open: boolean
  onClose: () => void
}

export function TicketTypeDialog({ event, ticketType, open, onClose }: Props) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [banner, setBanner] = useState<string[]>([])
  const [openedAt] = useState(() => new Date().toISOString())
  const form = useForm<Input, unknown, Output>({
    resolver: zodResolver(schema),
    defaultValues: {
      name: ticketType?.name ?? '',
      description: ticketType?.description ?? '',
      price: ticketType?.price ?? '',
      quantity_total: String(ticketType?.quantity_total ?? 100),
      max_per_purchase: String(ticketType?.max_per_purchase ?? 10),
      sale_start_at: toLocalInput(ticketType?.sale_start_at ?? openedAt),
      sale_end_at: toLocalInput(ticketType?.sale_end_at ?? event.start_at),
    },
  })
  const errors = form.formState.errors

  const save = useMutation({
    mutationFn: (values: Output) => {
      const data = { ...values, sale_start_at: fromLocalInput(values.sale_start_at), sale_end_at: fromLocalInput(values.sale_end_at) }
      return ticketType ? eventsApi.updateTicketType(event.id, ticketType.id, data) : eventsApi.createTicketType(event.id, data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all })
      notify(ticketType ? 'Ticket type updated.' : 'Ticket type added.')
      onClose()
    },
    onError: (error) => setBanner(applyServerErrors(error, form.setError, FIELDS)),
  })

  const submit = form.handleSubmit((values) => {
    setBanner([])
    save.mutate(values)
  })

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={ticketType ? `Edit ${ticketType.name}` : 'Add ticket type'}
      icon="ticket"
      description="Name, price and how many are on sale."
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            {ticketType ? 'Save' : 'Add ticket type'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
        <TextField label="Name" placeholder="Regular, VIP, Early Bird…" error={errors.name?.message} {...form.register('name')} />
        <TextAreaField label="Description" hint="Optional" rows={2} error={errors.description?.message} {...form.register('description')} />
        <div className="grid gap-4 sm:grid-cols-3">
          <TextField label="Price (ETB)" inputMode="decimal" error={errors.price?.message} {...form.register('price')} />
          <TextField
            label="Total quantity"
            type="number"
            min={1}
            hint={ticketType?.quantity_sold ? `${ticketType.quantity_sold} sold already` : undefined}
            error={errors.quantity_total?.message}
            {...form.register('quantity_total')}
          />
          <TextField label="Max per purchase" type="number" min={1} error={errors.max_per_purchase?.message} {...form.register('max_per_purchase')} />
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField label="Sales open" type="datetime-local" error={errors.sale_start_at?.message} {...form.register('sale_start_at')} />
          <TextField label="Sales close" type="datetime-local" error={errors.sale_end_at?.message} {...form.register('sale_end_at')} />
        </div>
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}

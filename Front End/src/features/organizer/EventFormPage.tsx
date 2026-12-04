import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { useNavigate, useParams } from 'react-router-dom'
import { z } from 'zod'
import { eventsApi, queryKeys, type EventDetail } from '@/api'
import { Button } from '@/components/ui/Button'
import { Card, CardBody } from '@/components/ui/Card'
import { SelectField, TextAreaField, TextField } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryView } from '@/components/ui/QueryView'
import { Alert } from '@/components/ui/States'
import { useToast } from '@/components/ui/toastContext'
import { applyServerErrors } from '@/lib/forms'
import { fromLocalInput, toLocalInput } from '@/lib/format'
import { CATEGORIES } from '../events/categories'

const schema = z
  .object({
    title: z.string().min(3, 'Give the event a title.').max(200),
    description: z.string().min(1, 'Describe the event.'),
    category: z.enum(['concert', 'conference', 'workshop', 'sports', 'other']),
    venue: z.string().min(2, 'Where does it take place?').max(255),
    start_at: z.string().min(1, 'Choose a start date and time.'),
    end_at: z.string().min(1, 'Choose an end date and time.'),
  })
  .refine((v) => !v.start_at || !v.end_at || new Date(v.end_at) > new Date(v.start_at), {
    path: ['end_at'],
    message: 'The event must end after it starts.',
  })
type Values = z.infer<typeof schema>
// Image errors are not tied to a form field, so they show in the banner.
const FIELDS = ['title', 'description', 'category', 'venue', 'start_at', 'end_at'] as const

export function EventFormPage() {
  const id = useParams().id
  if (!id) return <EventForm />
  return <EditEvent id={Number(id)} />
}

function EditEvent({ id }: { id: number }) {
  const query = useQuery({ queryKey: queryKeys.events.detail(id), queryFn: () => eventsApi.get(id) })
  return <QueryView query={query}>{(event) => <EventForm event={event} />}</QueryView>
}

function EventForm({ event }: { event?: EventDetail }) {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const notify = useToast()
  const [image, setImage] = useState<File | null>(null)
  const [banner, setBanner] = useState<string[]>([])
  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      title: event?.title ?? '',
      description: event?.description ?? '',
      category: event?.category ?? 'concert',
      venue: event?.venue ?? '',
      start_at: toLocalInput(event?.start_at),
      end_at: toLocalInput(event?.end_at),
    },
  })
  const errors = form.formState.errors

  const save = useMutation({
    mutationFn: (values: Values) => {
      const data = new FormData()
      data.set('title', values.title)
      data.set('description', values.description)
      data.set('category', values.category)
      data.set('venue', values.venue)
      data.set('start_at', fromLocalInput(values.start_at))
      data.set('end_at', fromLocalInput(values.end_at))
      if (image) data.set('image', image)
      return event ? eventsApi.update(event.id, data) : eventsApi.create(data)
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: queryKeys.events.all })
      notify(event ? 'Event updated.' : 'Event created. Add ticket types, then publish it.')
      navigate(`/app/events/${saved.id}`)
    },
    onError: (error) => setBanner(applyServerErrors(error, form.setError, FIELDS)),
  })

  return (
    <div className="mx-auto max-w-3xl">
      <PageHeader
        back={event ? { to: `/app/events/${event.id}`, label: event.title } : { to: '/app/events', label: 'Events' }}
        title={event ? 'Edit event' : 'New event'}
        description={event ? undefined : 'New events start as drafts. Attendees see them once you publish.'}
      />
      <Card>
        <CardBody>
          <form
            onSubmit={form.handleSubmit((values) => {
              setBanner([])
              save.mutate(values)
            })}
            className="space-y-5"
            noValidate
          >
            {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
            <TextField label="Title" error={errors.title?.message} {...form.register('title')} />
            <TextAreaField label="Description" rows={5} error={errors.description?.message} {...form.register('description')} />
            <div className="grid gap-5 sm:grid-cols-2">
              <SelectField label="Category" error={errors.category?.message} {...form.register('category')}>
                {CATEGORIES.map((c) => (
                  <option key={c.value} value={c.value}>
                    {c.label}
                  </option>
                ))}
              </SelectField>
              <TextField label="Venue" error={errors.venue?.message} {...form.register('venue')} />
              <TextField label="Starts" type="datetime-local" error={errors.start_at?.message} {...form.register('start_at')} />
              <TextField label="Ends" type="datetime-local" error={errors.end_at?.message} {...form.register('end_at')} />
            </div>
            <TextField
              label="Cover image"
              type="file"
              accept="image/*"
              hint={event?.image ? 'Leave empty to keep the current image.' : 'Optional. JPG or PNG, up to 5 MB.'}
              onChange={(e) => setImage(e.target.files?.[0] ?? null)}
              className="py-2 file:mr-3 file:rounded-md file:border-0 file:bg-slate-100 file:px-3 file:py-1 file:text-sm"
            />
            <div className="flex justify-end gap-2 border-t border-slate-100 pt-5">
              <Button variant="ghost" onClick={() => navigate(-1)}>
                Cancel
              </Button>
              <Button type="submit" loading={save.isPending}>
                {event ? 'Save changes' : 'Create event'}
              </Button>
            </div>
          </form>
        </CardBody>
      </Card>
    </div>
  )
}

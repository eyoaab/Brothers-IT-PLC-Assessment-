import { zodResolver } from '@hookform/resolvers/zod'
import { usePageRecovery } from '@/hooks/usePageRecovery'
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { Controller, useForm } from 'react-hook-form'
import { z } from 'zod'
import { eventsApi, queryKeys, staffApi, type StaffAccount, type StaffKind } from '@/api'
import { Badge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card } from '@/components/ui/Card'
import { Dialog } from '@/components/ui/Dialog'
import { Checkbox, TextField } from '@/components/ui/Field'
import { Icon } from '@/components/ui/Icon'
import { PageHeader } from '@/components/ui/PageHeader'
import { Pagination } from '@/components/ui/Pagination'
import { QueryView } from '@/components/ui/QueryView'
import { Alert, EmptyState } from '@/components/ui/States'
import { Table } from '@/components/ui/Table'
import { Tabs } from '@/components/ui/Tabs'
import { useToast } from '@/components/ui/toastContext'
import { applyServerErrors } from '@/lib/forms'
import { formatDateTime } from '@/lib/format'

const KIND_LABELS: Record<StaffKind, { title: string; singular: string; help: string }> = {
  pos: { title: 'Point of sale', singular: 'point-of-sale account', help: 'Box-office desks that sell tickets for cash at assigned events.' },
  scanner: { title: 'Scanners', singular: 'scanner account', help: 'Entrance staff who validate tickets for assigned events.' },
}

export function StaffPage() {
  const [kind, setKind] = useState<StaffKind>('pos')
  const [page, setPage] = useState(1)
  const [editing, setEditing] = useState<StaffAccount | 'new' | null>(null)
  const query = useQuery({ queryKey: queryKeys.staff(kind, { page }), queryFn: () => staffApi.list(kind, { page }), placeholderData: keepPreviousData })

  usePageRecovery(query.error, page, setPage)
  return (
    <div>
      <PageHeader
        title="Staff accounts"
        description="Create sign-ins for your box office and entrance staff and choose which events each one works."
        actions={
          <Button onClick={() => setEditing('new')}>
            <Icon name="plus" className="size-4" />
            New {KIND_LABELS[kind].singular}
          </Button>
        }
      />
      <Tabs
        tabs={[
          { value: 'pos', label: KIND_LABELS.pos.title },
          { value: 'scanner', label: KIND_LABELS.scanner.title },
        ]}
        value={kind}
        onChange={(value) => {
          setKind(value)
          setPage(1)
        }}
      />
      <Card>
        <QueryView query={query}>
          {(data) =>
            data.results.length === 0 ? (
              <EmptyState icon="users" title={`No ${KIND_LABELS[kind].title.toLowerCase()} accounts`} message={KIND_LABELS[kind].help} />
            ) : (
              <>
                <Table
                  caption="Staff accounts"
                  rows={data.results}
                  rowKey={(a) => a.id}
                  onRowClick={(a) => setEditing(a)}
                  columns={[
                    {
                      header: 'Account',
                      cell: (a) => (
                        <div>
                          <p className="font-medium text-ink">{a.display_name}</p>
                          <p className="text-xs text-dim">{a.email}</p>
                        </div>
                      ),
                    },
                    {
                      header: 'Events',
                      wrap: true,
                      cell: (a) =>
                        a.event_details.length === 0 ? (
                          <span className="text-dim">None</span>
                        ) : (
                          <div className="flex max-w-80 flex-wrap gap-1">
                            {a.event_details.map((e) => (
                              <Badge key={e.id}>{e.title}</Badge>
                            ))}
                          </div>
                        ),
                    },
                    { header: 'Last sign-in', hideOnMobile: true, cell: (a) => formatDateTime(a.last_login) },
                    { header: 'Status', cell: (a) => <Badge tone={a.is_active ? 'green' : 'neutral'}>{a.is_active ? 'Active' : 'Inactive'}</Badge> },
                  ]}
                />
                <Pagination data={data} onPageChange={setPage} />
              </>
            )
          }
        </QueryView>
      </Card>
      {editing && <StaffDialog kind={kind} account={editing === 'new' ? undefined : editing} onClose={() => setEditing(null)} />}
    </div>
  )
}

const FIELDS = ['email', 'password', 'display_name', 'location', 'events', 'is_active'] as const

function StaffDialog({ kind, account, onClose }: { kind: StaffKind; account?: StaffAccount; onClose: () => void }) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [banner, setBanner] = useState<string[]>([])
  const events = useQuery({
    queryKey: queryKeys.events.list({ mine: true, options: true, assignable: true }),
    queryFn: () => eventsApi.options({ mine: true, ordering: 'start_at' }),
  })

  const schema = z.object({
    email: z.email('Enter a valid email address.'),
    password: account
      ? z.union([z.literal(''), z.string().min(8, 'Use at least 8 characters.')])
      : z.string().min(8, 'Set a password of at least 8 characters.'),
    display_name: z.string().min(1, 'Give the account a name.').max(100),
    location: z.string().max(200),
    is_active: z.boolean(),
    events: z.array(z.number()),
  })
  type Values = z.infer<typeof schema>

  const form = useForm<Values>({
    resolver: zodResolver(schema),
    defaultValues: {
      email: account?.email ?? '',
      password: '',
      display_name: account?.display_name ?? '',
      location: account && 'location' in account ? (account.location ?? '') : '',
      is_active: account?.is_active ?? true,
      events: account?.events ?? account?.event_details.map((e) => e.id) ?? [],
    },
  })
  const errors = form.formState.errors

  const save = useMutation({
    mutationFn: (values: Values) => {
      const { password, location, ...rest } = values
      const data = { ...rest, ...(password ? { password } : {}), ...(kind === 'pos' ? { location } : {}) }
      return account ? staffApi.update(kind, account.id, data) : staffApi.create(kind, data)
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['staff'] })
      notify(account ? 'Account updated.' : 'Account created. Share the email and password with your staff member.')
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
      open
      onClose={onClose}
      title={account ? `Edit ${account.display_name}` : `New ${KIND_LABELS[kind].singular}`}
      icon={kind === 'scanner' ? 'scan' : 'cash'}
      description={KIND_LABELS[kind].help}
      footer={
        <>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button onClick={submit} loading={save.isPending}>
            {account ? 'Save' : 'Create account'}
          </Button>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
        <TextField label="Display name" placeholder={kind === 'pos' ? 'Main box office' : 'Gate A'} error={errors.display_name?.message} {...form.register('display_name')} />
        {kind === 'pos' && <TextField label="Location" hint="Optional" error={errors.location?.message} {...form.register('location')} />}
        <TextField label="Sign-in email" type="email" autoComplete="off" error={errors.email?.message} {...form.register('email')} />
        <TextField
          label={account ? 'New password' : 'Password'}
          type="password"
          autoComplete="new-password"
          hint={account ? 'Leave empty to keep the current password. Changing it signs the account out everywhere.' : undefined}
          error={errors.password?.message}
          {...form.register('password')}
        />
        <fieldset>
          <legend className="text-sm font-medium text-ink">Assigned events</legend>
          <Controller
            control={form.control}
            name="events"
            render={({ field }) => (
              <div className="mt-2 max-h-48 space-y-2 overflow-y-auto rounded-xl border border-line p-3">
                {events.isPending && <p className="text-sm text-dim">Loading events…</p>}
                {events.data?.results.length === 0 && <p className="text-sm text-dim">Create an event first.</p>}
                {events.data?.results.map((event) => (
                  <Checkbox
                    key={event.id}
                    label={
                      <span>
                        {event.title} <span className="text-xs text-dim">· {formatDateTime(event.start_at)}</span>
                      </span>
                    }
                    checked={field.value.includes(event.id)}
                    onChange={(e) => field.onChange(e.target.checked ? [...field.value, event.id] : field.value.filter((id) => id !== event.id))}
                  />
                ))}
              </div>
            )}
          />
          {errors.events && <p className="mt-1 text-xs text-danger">{errors.events.message}</p>}
        </fieldset>
        {account && <Checkbox label="Account is active" {...form.register('is_active')} />}
        <button type="submit" hidden />
      </form>
    </Dialog>
  )
}

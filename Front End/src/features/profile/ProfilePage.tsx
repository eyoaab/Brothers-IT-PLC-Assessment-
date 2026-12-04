import { zodResolver } from '@hookform/resolvers/zod'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { z } from 'zod'
import { authApi, queryKeys, tokens, type OrganizerProfile } from '@/api'
import { ROLE_LABELS } from '@/auth/roles'
import { useAuth, useCurrentUser } from '@/auth/useAuth'
import { StatusBadge } from '@/components/ui/Badge'
import { Button } from '@/components/ui/Button'
import { Card, CardBody, CardHeader } from '@/components/ui/Card'
import { TextAreaField, TextField } from '@/components/ui/Field'
import { PageHeader } from '@/components/ui/PageHeader'
import { QueryView } from '@/components/ui/QueryView'
import { Alert } from '@/components/ui/States'
import { useToast } from '@/components/ui/toastContext'
import { applyServerErrors } from '@/lib/forms'

export function ProfilePage() {
  const user = useCurrentUser()
  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <PageHeader title="Profile" description={`${user.email} · ${ROLE_LABELS[user.role]}`} />
      <PersonalDetails />
      {user.role === 'organizer' && <OrganizerDetails />}
      <ChangePassword />
    </div>
  )
}

const personalSchema = z.object({
  first_name: z.string().max(150),
  last_name: z.string().max(150),
  phone_number: z.string().max(32),
})
type PersonalValues = z.infer<typeof personalSchema>

function PersonalDetails() {
  const user = useCurrentUser()
  const { setUser } = useAuth()
  const notify = useToast()
  const [banner, setBanner] = useState<string[]>([])
  const form = useForm<PersonalValues>({
    resolver: zodResolver(personalSchema),
    defaultValues: { first_name: user.first_name, last_name: user.last_name, phone_number: user.phone_number },
  })
  const save = useMutation({
    mutationFn: authApi.updateMe,
    onSuccess: (updated) => {
      setUser(updated)
      notify('Profile saved.')
    },
    onError: (error) => setBanner(applyServerErrors(error, form.setError, Object.keys(personalSchema.shape))),
  })
  return (
    <Card>
      <CardHeader title="Personal details" />
      <CardBody>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
          {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="First name" error={form.formState.errors.first_name?.message} {...form.register('first_name')} />
            <TextField label="Last name" error={form.formState.errors.last_name?.message} {...form.register('last_name')} />
          </div>
          <TextField label="Phone number" type="tel" error={form.formState.errors.phone_number?.message} {...form.register('phone_number')} />
          <div className="flex justify-end">
            <Button type="submit" loading={save.isPending}>
              Save
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

const organizerSchema = z.object({
  organization_name: z.string().min(2, 'Enter the organization name.').max(200),
  description: z.string(),
  contact_phone: z.string().max(32),
  website: z.union([z.literal(''), z.url('Enter a full URL, e.g. https://example.com')]),
})
type OrganizerValues = z.infer<typeof organizerSchema>

function OrganizerDetails() {
  const query = useQuery({ queryKey: queryKeys.organizerProfile, queryFn: authApi.organizerProfile })
  return <QueryView query={query}>{(profile) => <OrganizerForm profile={profile} />}</QueryView>
}

function OrganizerForm({ profile }: { profile: OrganizerProfile }) {
  const queryClient = useQueryClient()
  const notify = useToast()
  const [banner, setBanner] = useState<string[]>([])
  const form = useForm<OrganizerValues>({
    resolver: zodResolver(organizerSchema),
    defaultValues: {
      organization_name: profile.organization_name,
      description: profile.description ?? '',
      contact_phone: profile.contact_phone ?? '',
      website: profile.website ?? '',
    },
  })
  const errors = form.formState.errors
  const save = useMutation({
    mutationFn: authApi.updateOrganizerProfile,
    onSuccess: (saved) => {
      queryClient.setQueryData(queryKeys.organizerProfile, saved)
      notify('Organizer profile saved.')
    },
    onError: (error) => setBanner(applyServerErrors(error, form.setError, Object.keys(organizerSchema.shape))),
  })
  return (
    <Card>
      <CardHeader title="Organizer profile" actions={<StatusBadge status={profile.status} />} />
      <CardBody>
        <form onSubmit={form.handleSubmit((v) => save.mutate(v))} className="space-y-4" noValidate>
          {profile.review_notes && <Alert tone="info">Administrator notes: {profile.review_notes}</Alert>}
          {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
          <TextField label="Organization name" error={errors.organization_name?.message} {...form.register('organization_name')} />
          <TextAreaField label="Description" rows={3} error={errors.description?.message} {...form.register('description')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Contact phone" error={errors.contact_phone?.message} {...form.register('contact_phone')} />
            <TextField label="Website" type="url" error={errors.website?.message} {...form.register('website')} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={save.isPending}>
              Save
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

const passwordSchema = z
  .object({
    current_password: z.string().min(1, 'Enter your current password.'),
    new_password: z.string().min(8, 'Use at least 8 characters.'),
    confirm: z.string(),
  })
  .refine((v) => v.new_password === v.confirm, { path: ['confirm'], message: 'Passwords do not match.' })
type PasswordValues = z.infer<typeof passwordSchema>

function ChangePassword() {
  const notify = useToast()
  const [banner, setBanner] = useState<string[]>([])
  const form = useForm<PasswordValues>({ resolver: zodResolver(passwordSchema), defaultValues: { current_password: '', new_password: '', confirm: '' } })
  const errors = form.formState.errors
  const change = useMutation({
    mutationFn: (v: PasswordValues) => authApi.changePassword(v.current_password, v.new_password),
    onSuccess: (pair) => {
      // Every other session was revoked; keep this one with the new tokens.
      tokens.set(pair.access, pair.refresh)
      form.reset()
      notify('Password changed. Other devices were signed out.')
    },
    onError: (error) => setBanner(applyServerErrors(error, form.setError, ['current_password', 'new_password'])),
  })
  return (
    <Card>
      <CardHeader title="Change password" description="Signs you out on every other device." />
      <CardBody>
        <form
          onSubmit={form.handleSubmit((v) => {
            setBanner([])
            change.mutate(v)
          })}
          className="space-y-4"
          noValidate
        >
          {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
          <TextField label="Current password" type="password" autoComplete="current-password" error={errors.current_password?.message} {...form.register('current_password')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="New password" type="password" autoComplete="new-password" error={errors.new_password?.message} {...form.register('new_password')} />
            <TextField label="Confirm new password" type="password" autoComplete="new-password" error={errors.confirm?.message} {...form.register('confirm')} />
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={change.isPending}>
              Change password
            </Button>
          </div>
        </form>
      </CardBody>
    </Card>
  )
}

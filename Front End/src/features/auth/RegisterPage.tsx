import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { authApi } from '@/api'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/Button'
import { TextAreaField, TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/States'
import { applyServerErrors } from '@/lib/forms'
import { AuthCard } from './AuthCard'

const personal = {
  first_name: z.string().max(150),
  last_name: z.string().max(150),
  email: z.email('Enter a valid email address.'),
  phone_number: z.string().max(32),
  password: z.string().min(8, 'Use at least 8 characters.'),
}

const organizerSchema = z.object({
  ...personal,
  organization_name: z.string().min(2, 'Enter your organization name.'),
  description: z.string(),
  contact_phone: z.string().max(32),
  website: z.union([z.literal(''), z.url('Enter a full URL, e.g. https://example.com')]),
})
// Attendees fill in the personal fields only; the organization fields stay empty.
const attendeeSchema = organizerSchema.extend({ organization_name: z.string() })
type OrganizerValues = z.infer<typeof organizerSchema>

const FIELDS = ['first_name', 'last_name', 'email', 'phone_number', 'password', 'organization_name', 'description', 'contact_phone', 'website'] as const

function RegisterForm({ organizer }: { organizer: boolean }) {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [banner, setBanner] = useState<string[]>([])
  const form = useForm<OrganizerValues>({
    resolver: zodResolver(organizer ? organizerSchema : attendeeSchema),
    defaultValues: { first_name: '', last_name: '', email: '', phone_number: '', password: '', organization_name: '', description: '', contact_phone: '', website: '' },
  })
  const errors = form.formState.errors

  const onSubmit = form.handleSubmit(async (values) => {
    setBanner([])
    try {
      if (organizer) await authApi.registerOrganizer(values)
      else {
        const { first_name, last_name, email, phone_number, password } = values
        await authApi.register({ first_name, last_name, email, phone_number, password })
      }
      await login(values.email, values.password)
      navigate(organizer ? '/app' : '/', { replace: true })
    } catch (error) {
      setBanner(applyServerErrors(error, form.setError, FIELDS))
    }
  })

  return (
    <form onSubmit={onSubmit} className="space-y-4" noValidate>
      {banner.length > 0 && <Alert tone="error">{banner.join(' ')}</Alert>}
      {organizer && (
        <>
          <TextField label="Organization name" error={errors.organization_name?.message} {...form.register('organization_name')} />
          <TextAreaField label="About your organization" hint="Optional" error={errors.description?.message} {...form.register('description')} />
          <div className="grid gap-4 sm:grid-cols-2">
            <TextField label="Contact phone" hint="Optional" error={errors.contact_phone?.message} {...form.register('contact_phone')} />
            <TextField label="Website" type="url" hint="Optional" error={errors.website?.message} {...form.register('website')} />
          </div>
          <hr className="border-slate-100" />
        </>
      )}
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField label="First name" autoComplete="given-name" error={errors.first_name?.message} {...form.register('first_name')} />
        <TextField label="Last name" autoComplete="family-name" error={errors.last_name?.message} {...form.register('last_name')} />
      </div>
      <TextField label="Email" type="email" autoComplete="email" error={errors.email?.message} {...form.register('email')} />
      <TextField label="Phone number" type="tel" autoComplete="tel" hint="Optional" error={errors.phone_number?.message} {...form.register('phone_number')} />
      <TextField label="Password" type="password" autoComplete="new-password" hint="At least 8 characters; avoid common passwords." error={errors.password?.message} {...form.register('password')} />
      <Button type="submit" block loading={form.formState.isSubmitting}>
        {organizer ? 'Apply as organizer' : 'Create account'}
      </Button>
    </form>
  )
}

export function RegisterPage() {
  return (
    <AuthCard
      title="Create your account"
      description="Buy tickets online and keep them on your phone."
      footer={<>Already registered? <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700 hover:underline">Sign in</Link></>}
    >
      <RegisterForm organizer={false} />
    </AuthCard>
  )
}

export function OrganizerRegisterPage() {
  return (
    <AuthCard
      title="Sell tickets with us"
      description="Register your organization. An administrator reviews new organizers before they can publish events."
      footer={<>Already registered? <Link to="/login" className="font-semibold text-brand-600 hover:text-brand-700 hover:underline">Sign in</Link></>}
    >
      <RegisterForm organizer />
    </AuthCard>
  )
}

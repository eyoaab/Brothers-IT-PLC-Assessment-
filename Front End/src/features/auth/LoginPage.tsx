import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { errorMessage } from '@/api'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/Button'
import { TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/States'
import { AuthCard } from './AuthCard'

const schema = z.object({
  email: z.email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})
type Values = z.infer<typeof schema>

const DEMO_ACCOUNTS = [
  ['Attendee', 'attendee@demo.test'],
  ['Organizer', 'organizer@demo.test'],
  ['Admin', 'admin@demo.test'],
  ['Point of sale', 'pos@demo.test'],
  ['Scanner', 'scanner@demo.test'],
] as const

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from ?? '/app'
  const [error, setError] = useState<string | null>(null)
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })

  if (user) return <Navigate to={from} replace />

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setError(null)
    try {
      await login(email, password)
      navigate(from, { replace: true })
    } catch (err) {
      setError(errorMessage(err))
    }
  })

  return (
    <AuthCard
      title="Sign in"
      description="Welcome back. Staff accounts use the credentials from their organizer."
      footer={
        <>
          New here? <Link to="/register" className="font-semibold text-brand-600 underline-offset-4 hover:text-brand-700 hover:underline">Create an account</Link>
          {' · '}
          <Link to="/register/organizer" className="font-semibold text-brand-600 underline-offset-4 hover:text-brand-700 hover:underline">Become an organizer</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" error={form.formState.errors.email?.message} {...form.register('email')} />
        <TextField label="Password" type="password" autoComplete="current-password" error={form.formState.errors.password?.message} {...form.register('password')} />
        <Button type="submit" block loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>
      <details className="mt-6 rounded-xl border border-dashed border-slate-200 bg-slate-50/70 px-4 py-3 text-sm text-slate-600">
        <summary className="cursor-pointer font-medium text-slate-700">Demo accounts</summary>
        <p className="mt-2 text-xs">Password for all: <code className="font-mono">Demo@12345</code></p>
        <div className="mt-2 flex flex-wrap gap-1.5">
          {DEMO_ACCOUNTS.map(([label, email]) => (
            <button
              key={email}
              type="button"
              className="rounded-full border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 transition-colors hover:border-brand-300 hover:bg-brand-50 hover:text-brand-700"
              onClick={() => {
                form.setValue('email', email)
                form.setValue('password', 'Demo@12345')
              }}
            >
              {label}
            </button>
          ))}
        </div>
      </details>
    </AuthCard>
  )
}

import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate, useLocation, useNavigate } from 'react-router-dom'
import { z } from 'zod'
import { errorMessage } from '@/api'
import { landingPath } from '@/auth/access'
import { useAuth } from '@/auth/useAuth'
import { Button } from '@/components/ui/Button'
import { PasswordField, TextField } from '@/components/ui/Field'
import { Alert } from '@/components/ui/States'
import { AuthCard } from './AuthCard'

const schema = z.object({
  email: z.email('Enter a valid email address.'),
  password: z.string().min(1, 'Enter your password.'),
})
type Values = z.infer<typeof schema>

export function LoginPage() {
  const { login, user } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const from = (location.state as { from?: string } | null)?.from
  const [error, setError] = useState<string | null>(null)
  const form = useForm<Values>({ resolver: zodResolver(schema), defaultValues: { email: '', password: '' } })

  if (user) return <Navigate to={landingPath(user.role, from)} replace />

  const onSubmit = form.handleSubmit(async ({ email, password }) => {
    setError(null)
    try {
      const signedIn = await login(email, password)
      navigate(landingPath(signedIn.role, from), { replace: true })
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
          New here? <Link to="/register" className="link">Create an account</Link>
          {' · '}
          <Link to="/register/organizer" className="link">Become an organizer</Link>
        </>
      }
    >
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        {error && <Alert tone="error">{error}</Alert>}
        <TextField label="Email" type="email" autoComplete="email" error={form.formState.errors.email?.message} {...form.register('email')} />
        <PasswordField label="Password" autoComplete="current-password" error={form.formState.errors.password?.message} {...form.register('password')} />
        <Button type="submit" block loading={form.formState.isSubmitting}>
          Sign in
        </Button>
      </form>
    </AuthCard>
  )
}

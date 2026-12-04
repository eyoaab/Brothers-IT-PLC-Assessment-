import { ButtonLink } from '@/components/ui/Button'
import { EmptyState } from '@/components/ui/States'

export function NotFoundPage() {
  return <EmptyState title="Page not found" message="The page you are looking for does not exist." action={<ButtonLink to="/">Go home</ButtonLink>} />
}

import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { ApiError } from '@/api/errors'

/**
 * Copy server-side validation errors onto matching form fields. Returns the
 * errors that did not match a field, so the caller can show them in a banner.
 */
export function applyServerErrors<T extends FieldValues>(error: unknown, setError: UseFormSetError<T>, fields: readonly string[]): string[] {
  if (!(error instanceof ApiError)) return []
  const unmatched: string[] = []
  for (const [field, message] of Object.entries(error.fieldErrors())) {
    if (fields.includes(field)) setError(field as Path<T>, { type: 'server', message })
    else unmatched.push(message)
  }
  if (error.code !== 'validation_error') unmatched.push(error.message)
  return unmatched
}

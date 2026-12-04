/** Shape of every error the backend returns: {"error": {code, message, details}}. */
export interface ApiErrorBody {
  code: string
  message: string
  details: Record<string, unknown>
}

export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly details: Record<string, unknown>

  constructor(status: number, body: ApiErrorBody) {
    super(body.message)
    this.name = 'ApiError'
    this.status = status
    this.code = body.code
    this.details = body.details
  }

  /** Validation messages keyed by field ("non_field_errors" for the rest). */
  fieldErrors(): Record<string, string> {
    if (this.code !== 'validation_error') return {}
    const errors: Record<string, string> = {}
    for (const [field, value] of Object.entries(this.details)) {
      const message = firstMessage(value)
      if (message) errors[field] = message
    }
    return errors
  }
}

function firstMessage(value: unknown): string | undefined {
  if (typeof value === 'string') return value
  if (Array.isArray(value)) {
    for (const item of value) {
      const message = firstMessage(item)
      if (message) return message
    }
  }
  if (value && typeof value === 'object') {
    for (const item of Object.values(value)) {
      const message = firstMessage(item)
      if (message) return message
    }
  }
  return undefined
}

export function isApiErrorBody(value: unknown): value is { error: ApiErrorBody } {
  if (!value || typeof value !== 'object' || !('error' in value)) return false
  const error = (value as { error: unknown }).error
  return !!error && typeof error === 'object' && 'code' in error && 'message' in error
}

/** Human-readable message for any thrown value. */
export function errorMessage(error: unknown, fallback = 'Something went wrong. Please try again.'): string {
  if (error instanceof ApiError) {
    const fields = Object.values(error.fieldErrors())
    return fields.length > 0 ? fields.join(' ') : error.message
  }
  if (error instanceof Error && error.message) return error.message
  return fallback
}

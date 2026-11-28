/** Shows a failed save: the server's field errors under the fields, or a message. */
import type { FieldValues, Path, UseFormSetError } from 'react-hook-form'
import { toast } from 'sonner'
import { ApiError } from '@/lib/api'

export function showSaveError<T extends FieldValues>(
  error: unknown,
  setError: UseFormSetError<T>,
  fields: readonly string[],
) {
  const fieldErrors = error instanceof ApiError ? error.fieldErrors : {}
  const known = Object.entries(fieldErrors).filter(([field]) => fields.includes(field))
  known.forEach(([field, message]) => setError(field as Path<T>, { type: 'server', message }))
  if (known.length === 0) toast("Couldn't save. Try again.")
}

/** Text from a form field, with an empty value sent as null. */
export function orNull(value: string | undefined | null): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed === '' ? null : trimmed
}

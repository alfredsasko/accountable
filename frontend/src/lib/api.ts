/** A fetch wrapper: JSON in and out, field errors from a 422, and an "unreachable" error. */

export type FieldErrors = Record<string, string>

export class ApiError extends Error {
  status: number
  fieldErrors: FieldErrors
  unreachable: boolean

  constructor(message: string, options: { status?: number; fieldErrors?: FieldErrors; unreachable?: boolean } = {}) {
    super(message)
    this.name = 'ApiError'
    this.status = options.status ?? 0
    this.fieldErrors = options.fieldErrors ?? {}
    this.unreachable = options.unreachable ?? false
  }
}

// Told whenever a call can't reach the server, so the app can show its banner.
const unreachableListeners = new Set<() => void>()

export function onUnreachable(listener: () => void): () => void {
  unreachableListeners.add(listener)
  return () => unreachableListeners.delete(listener)
}

function unreachable(status = 0): ApiError {
  unreachableListeners.forEach((listener) => listener())
  return new ApiError("Can't reach Accountable.", { status, unreachable: true })
}

export function isUnreachable(error: unknown): boolean {
  return error instanceof ApiError && error.unreachable
}

/** Client errors (4xx) won't change on a retry, so only the rest are retried. */
export function isWorthRetrying(error: unknown): boolean {
  return !(error instanceof ApiError) || error.unreachable || error.status >= 500
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers: body === undefined ? undefined : { 'Content-Type': 'application/json' },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw unreachable()
  }

  if (response.status === 503 && response.headers.get('x-accountable-unreachable')) {
    throw unreachable(503)
  }
  if (response.status === 204) return undefined as T

  let data: unknown = null
  try {
    data = await response.json()
  } catch {
    data = null
  }
  if (!response.ok) {
    const payload = (data ?? {}) as { errors?: FieldErrors; detail?: unknown }
    const message = typeof payload.detail === 'string' ? payload.detail : 'Something went wrong.'
    throw new ApiError(message, { status: response.status, fieldErrors: payload.errors ?? {} })
  }
  return data as T
}

export type Ref = { id: number; name: string }

export const api = {
  get: <T>(path: string) => request<T>('GET', path),
  post: <T>(path: string, body?: unknown) => request<T>('POST', path, body ?? {}),
  patch: <T>(path: string, body: unknown) => request<T>('PATCH', path, body),
  delete: (path: string) => request<void>('DELETE', path),
}

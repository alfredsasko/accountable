/** A fetch wrapper: JSON in and out, the sign-in token, field errors from a 422,
 *  an "unreachable" error, and ending the session when the server refuses it. */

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

/** The session a request is sent for. Set by features/auth/session.ts. */
export type RequestSession = {
  token: string | null
  /** Still the session signed in here: nobody has signed out or in since. */
  isCurrent: () => boolean
  /** The server refused its token (a 401), so the session has ended. */
  refused: () => void
}

// Taken just before each request, so an expired token is renewed first. Until
// features/auth/session.ts sets it, as in component tests, requests carry no token.
let currentSession: () => Promise<RequestSession> = async () => ({
  token: null,
  isCurrent: () => true,
  refused: () => {},
})

export function setSessionSource(source: () => Promise<RequestSession>) {
  currentSession = source
}

// The same words as the server's when it can't check a sign-in.
const CANT_CHECK_SIGN_IN = "Can't check the sign-in right now. Try again."

/** The answer to a request from a session that has ended: it never settles, so
 *  nothing it would set off (a message, a cache write, signing out) reaches whoever
 *  is signed in now. */
function dropped<T>(): Promise<T> {
  return new Promise<T>(() => {})
}

export function isUnreachable(error: unknown): boolean {
  return error instanceof ApiError && error.unreachable
}

/** Client errors (4xx) won't change on a retry, so only the rest are retried. */
export function isWorthRetrying(error: unknown): boolean {
  return !(error instanceof ApiError) || error.unreachable || error.status >= 500
}

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE'

async function readJson(response: Response): Promise<unknown> {
  if (response.status === 204) return undefined
  try {
    return await response.json()
  } catch {
    return null
  }
}

export async function request<T>(method: Method, path: string, body?: unknown): Promise<T> {
  const session = await currentSession().catch(() => {
    // The token can't be renewed for now. Sent without one, it would sign the person out.
    throw new ApiError(CANT_CHECK_SIGN_IN, { status: 503 })
  })
  if (!session.isCurrent()) return dropped()
  const headers: Record<string, string> = {}
  if (body !== undefined) headers['Content-Type'] = 'application/json'
  if (session.token) headers.Authorization = `Bearer ${session.token}`
  let response: Response
  try {
    response = await fetch(`/api${path}`, {
      method,
      headers,
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    if (!session.isCurrent()) return dropped()
    throw unreachable()
  }
  if (response.status === 401) session.refused()
  const data = await readJson(response)
  if (!session.isCurrent()) return dropped()

  if (response.status === 503 && response.headers.get('x-accountable-unreachable')) {
    throw unreachable(503)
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

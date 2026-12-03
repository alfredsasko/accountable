/** What a sign-in client does, and the one for Supabase Auth. The test one is in testClient.ts. */
import { AuthClient, isAuthApiError, isAuthRetryableFetchError, type Session } from '@supabase/auth-js'

export type SessionUser = { id: string; email: string; name: string }
export type SignedIn = { token: string; user: SessionUser }

export interface SignInClient {
  /** The session saved in this browser, renewed first if its token has run out.
   *  Throws SessionUnavailable if it can't be renewed for now. */
  getSession(): Promise<SignedIn | null>
  signIn(email: string, password: string): Promise<SignedIn>
  signOut(): Promise<void>
  /** Tells the listener who's signed in when that changes without this tab doing it:
   *  another tab signed in or out, or the session ended on its own. */
  onChange(listener: (user: SessionUser | null) => void): void
}

/** The session is still saved, but its token ran out and can't be renewed for now,
 *  such as while Supabase can't be reached. It isn't signed out. */
export class SessionUnavailable extends Error {
  constructor() {
    super("Can't renew the sign-in right now.")
    this.name = 'SessionUnavailable'
  }
}

/** Why signing in failed: the wrong email or password, or the service can't be reached. */
export class SignInFailed extends Error {
  reason: 'wrong' | 'unreachable'

  constructor(reason: 'wrong' | 'unreachable') {
    super(reason === 'wrong' ? 'Wrong email or password.' : "Can't reach the sign-in service.")
    this.name = 'SignInFailed'
    this.reason = reason
  }
}

function fromSession(session: Session): SignedIn {
  const name = session.user.user_metadata?.display_name
  return {
    token: session.access_token,
    user: { id: session.user.id, email: session.user.email ?? '', name: typeof name === 'string' ? name : '' },
  }
}

/** Supabase Auth: keeps the session in local storage and renews it in the background. */
export function supabaseClient(url: string, publishableKey: string): SignInClient {
  const auth = new AuthClient({
    url: `${url.replace(/\/$/, '')}/auth/v1`,
    headers: { apikey: publishableKey },
    storageKey: 'accountable-session',
    persistSession: true,
    autoRefreshToken: true,
    detectSessionInUrl: false,
  })
  return {
    async getSession() {
      const { data, error } = await auth.getSession()
      if (data.session) return fromSession(data.session)
      // Supabase keeps the session when renewing it fails for a reason that may pass,
      // but answers with none. Taken as signed out, it would end the session for good.
      if (isAuthRetryableFetchError(error)) throw new SessionUnavailable()
      return null
    },
    async signIn(email, password) {
      const { data, error } = await auth.signInWithPassword({ email, password }).catch(() => {
        throw new SignInFailed('unreachable')
      })
      if (data.session) return fromSession(data.session)
      // Supabase answers a wrong email or password with a 400. Anything else,
      // such as no connection or a 500, means it couldn't be reached.
      const wrong = isAuthApiError(error) && error.status >= 400 && error.status < 500
      throw new SignInFailed(wrong ? 'wrong' : 'unreachable')
    },
    async signOut() {
      await auth.signOut({ scope: 'local' })
    },
    onChange(listener) {
      // Supabase tells every tab of this browser, this one included.
      auth.onAuthStateChange((_event, session) => listener(session ? fromSession(session).user : null))
    },
  }
}

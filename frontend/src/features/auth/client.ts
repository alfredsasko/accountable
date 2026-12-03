/** What a sign-in client does, and the one for Supabase Auth. The test one is in testClient.ts. */
import { AuthClient, isAuthApiError, type Session } from '@supabase/auth-js'

export type SessionUser = { id: string; email: string; name: string }
export type SignedIn = { token: string; user: SessionUser }

export interface SignInClient {
  /** The session saved in this browser, renewed first if its token has run out. */
  getSession(): Promise<SignedIn | null>
  signIn(email: string, password: string): Promise<SignedIn>
  signOut(): Promise<void>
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
      const { data } = await auth.getSession()
      return data.session ? fromSession(data.session) : null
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
  }
}

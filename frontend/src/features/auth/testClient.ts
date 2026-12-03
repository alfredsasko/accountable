/** The test sign-in, for test mode: POST /api/test/sign-in, with the session in
 *  local storage. It never talks to Supabase. */
import { SignInFailed, type SessionUser, type SignInClient, type SignedIn } from './client'

// The end-to-end tests put a session here too, to start signed in (e2e/fixtures.ts).
export const TEST_SESSION_KEY = 'accountable-test-session'

type TestSession = { access_token: string; user: SessionUser }

function saved(): SignedIn | null {
  try {
    const session = JSON.parse(localStorage.getItem(TEST_SESSION_KEY) ?? 'null') as TestSession | null
    if (typeof session?.access_token !== 'string' || typeof session.user?.id !== 'string') return null
    return { token: session.access_token, user: session.user }
  } catch {
    return null
  }
}

export function testClient(): SignInClient {
  return {
    getSession: async () => saved(),
    async signIn(email, password) {
      const response = await fetch('/api/test/sign-in', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email, password }),
      }).catch(() => {
        throw new SignInFailed('unreachable')
      })
      if (response.status === 401) throw new SignInFailed('wrong')
      if (!response.ok) throw new SignInFailed('unreachable')
      const session = (await response.json()) as TestSession
      localStorage.setItem(TEST_SESSION_KEY, JSON.stringify(session))
      return { token: session.access_token, user: session.user }
    },
    signOut: async () => localStorage.removeItem(TEST_SESSION_KEY),
    onChange(listener) {
      // The browser tells the other tabs when one of them changes local storage.
      window.addEventListener('storage', (event) => {
        if (event.key === TEST_SESSION_KEY || event.key === null) listener(saved()?.user ?? null)
      })
    },
  }
}

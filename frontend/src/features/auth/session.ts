/** Who's signed in, in this browser: signing in and out, the token for each API
 *  request, and ending the session when the server refuses it. */
import { useSyncExternalStore } from 'react'
import { queryClient } from '@/app/queryClient'
import { onSignedOut, setAccessTokenSource } from '@/lib/api'
import { SignInFailed, supabaseClient, type SessionUser, type SignInClient } from './client'
import { getConfig } from './config'
import { testClient } from './testClient'

export type { SessionUser } from './client'

export type AuthState =
  | { status: 'loading' }
  /** ended: the session ended on its own, rather than by signing out */
  | { status: 'signedOut'; ended: boolean }
  | { status: 'signedIn'; user: SessionUser }

let state: AuthState = { status: 'loading' }
let client: SignInClient | null = null
let starting: Promise<void> | null = null
const listeners = new Set<() => void>()

function setState(next: AuthState) {
  state = next
  listeners.forEach((listener) => listener())
}

async function getClient(): Promise<SignInClient> {
  if (client) return client
  const config = await getConfig()
  client = config.mode === 'test' ? testClient() : supabaseClient(config.url, config.publishable_key)
  return client
}

/** Picks up the session saved in this browser, once. */
export function startSession(): Promise<void> {
  starting ??= (async () => {
    try {
      const session = await (await getClient()).getSession()
      setState(session ? { status: 'signedIn', user: session.user } : { status: 'signedOut', ended: false })
    } catch {
      // The server can't be reached. Signing in tries again.
      setState({ status: 'signedOut', ended: false })
    }
  })()
  return starting
}

/** Throws SignInFailed with the reason. */
export async function signIn(email: string, password: string): Promise<void> {
  const signInClient = await getClient().catch(() => {
    throw new SignInFailed('unreachable')
  })
  const session = await signInClient.signIn(email, password)
  setState({ status: 'signedIn', user: session.user })
}

/** Ends the session in this browser and clears everything the app had loaded,
 *  so the next person to sign in never sees the last person's screens. */
async function endSession(ended: boolean) {
  setState({ status: 'signedOut', ended })
  await queryClient.cancelQueries()
  queryClient.clear()
  await client?.signOut()
}

export function signOut(): Promise<void> {
  return endSession(false)
}

/** The current token, renewed first if it has run out. Null when signed out. */
export async function getAccessToken(): Promise<string | null> {
  if (state.status !== 'signedIn' || !client) return null
  return (await client.getSession())?.token ?? null
}

setAccessTokenSource(getAccessToken)
onSignedOut(() => {
  if (state.status === 'signedIn') void endSession(true)
})

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function useAuthState(): AuthState {
  return useSyncExternalStore(subscribe, () => state)
}

/** The signed-in person, or null. */
export function useSession(): SessionUser | null {
  const current = useAuthState()
  return current.status === 'signedIn' ? current.user : null
}

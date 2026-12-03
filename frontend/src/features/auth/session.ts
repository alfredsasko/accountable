/** Who's signed in, in this browser: signing in and out, following the other tabs,
 *  the token for each API request, and ending the session when the server refuses it. */
import { useSyncExternalStore } from 'react'
import { toast } from 'sonner'
import { queryClient } from '@/app/queryClient'
import { setSessionSource, type RequestSession } from '@/lib/api'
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
// Counts up each time the person signed in here changes, signing out included, so
// a request knows whether the session it was sent for is still the current one.
let sessionNumber = 0
let client: SignInClient | null = null
let starting: Promise<void> | null = null
const listeners = new Set<() => void>()

const signedInId = (auth: AuthState) => (auth.status === 'signedIn' ? auth.user.id : null)

/** Every change of state goes through here. When the person changes, everything
 *  the app had for the last one goes: its data, its messages and its requests
 *  still on the way, whose answers are dropped (lib/api.ts). */
function setState(next: AuthState) {
  if (signedInId(next) !== signedInId(state)) {
    sessionNumber += 1
    toast.dismiss()
    void queryClient.cancelQueries()
    queryClient.clear()
  }
  state = next
  listeners.forEach((listener) => listener())
}

/** Someone signed in or out in another tab, or the session ended on its own. */
function changedElsewhere(user: SessionUser | null) {
  if (state.status === 'loading') return // startSession() is reading it
  if (user) {
    if (user.id !== signedInId(state)) setState({ status: 'signedIn', user })
  } else if (state.status === 'signedIn') {
    setState({ status: 'signedOut', ended: true })
  }
}

async function getClient(): Promise<SignInClient> {
  if (client) return client
  const config = await getConfig()
  client = config.mode === 'test' ? testClient() : supabaseClient(config.url, config.publishable_key)
  client.onChange(changedElsewhere)
  return client
}

/** Picks up the session saved in this browser, once. */
export function startSession(): Promise<void> {
  starting ??= (async () => {
    try {
      const session = await (await getClient()).getSession()
      setState(session ? { status: 'signedIn', user: session.user } : { status: 'signedOut', ended: false })
    } catch {
      // The server or the sign-in service can't be reached. Signing in tries again.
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
  await client?.signOut()
}

export function signOut(): Promise<void> {
  return endSession(false)
}

/** The session a request is sent for, with its token, renewed first if it has run out. */
async function requestSession(): Promise<RequestSession> {
  const number = sessionNumber
  const isCurrent = () => number === sessionNumber && state.status === 'signedIn'
  const refused = () => {
    if (isCurrent()) void endSession(true)
  }
  if (!isCurrent() || !client) return { token: null, isCurrent, refused }
  const session = await client.getSession()
  // The saved session may have changed before this tab heard: someone signed in or
  // out in another tab, or it couldn't be renewed. Then the request isn't sent.
  if (isCurrent()) changedElsewhere(session?.user ?? null)
  return { token: session?.token ?? null, isCurrent, refused }
}

setSessionSource(requestSession)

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

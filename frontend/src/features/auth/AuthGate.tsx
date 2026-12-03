import { useEffect, type ReactNode } from 'react'
import SignInPage from './SignInPage'
import { startSession, useAuthState } from './session'

/** Shows the app only when signed in. Signed out, every address shows the sign-in
 *  screen in place of its page, so the page asked for opens after signing in. */
export default function AuthGate({ children }: { children: ReactNode }) {
  const auth = useAuthState()

  useEffect(() => {
    void startSession()
  }, [])

  // While the saved session is read: only the page background, for a moment.
  if (auth.status === 'loading') return null
  if (auth.status === 'signedOut') return <SignInPage ended={auth.ended} />
  return children
}

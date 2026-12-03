import { useEffect, useRef, useState, type FormEvent } from 'react'
import Field from '@/components/Field'
import { SignInFailed } from './client'
import { signIn } from './session'
import styles from './SignInPage.module.css'

const MESSAGES = {
  wrong: 'Wrong email or password.',
  unreachable: "Can't reach the sign-in service. Check your internet connection and try again.",
}

/** Shown at every address while signed out. ended: the last session ended on its own. */
export default function SignInPage({ ended = false }: { ended?: boolean }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [failed, setFailed] = useState<keyof typeof MESSAGES | null>(null)
  const emailInput = useRef<HTMLInputElement>(null)

  useEffect(() => emailInput.current?.focus(), [])

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (!email.trim() || !password || busy) return
    setBusy(true)
    setFailed(null)
    try {
      // On success the app replaces this screen, so there's nothing more to do here.
      await signIn(email.trim(), password)
    } catch (error) {
      setFailed(error instanceof SignInFailed ? error.reason : 'unreachable')
      setBusy(false)
    }
  }

  return (
    <main className={styles.page}>
      <form className={styles.panel} onSubmit={submit} aria-label="Sign in">
        <div className={styles.brand}>
          <div className={styles.mark} aria-hidden="true">
            A
          </div>
          <h1 className={styles.name}>Accountable</h1>
        </div>
        <p className={styles.tagline}>Sales, kept in one place.</p>

        <Field id="sign-in-email" label="Email">
          <input
            ref={emailInput}
            id="sign-in-email"
            className="input"
            type="email"
            autoComplete="username"
            value={email}
            onChange={(event) => setEmail(event.target.value)}
          />
        </Field>
        <Field id="sign-in-password" label="Password">
          <input
            id="sign-in-password"
            className="input"
            type="password"
            autoComplete="current-password"
            value={password}
            onChange={(event) => setPassword(event.target.value)}
          />
        </Field>
        <button
          type="submit"
          className={`btn btn-primary ${styles.submit}`}
          disabled={!email.trim() || !password || busy}
        >
          {busy ? 'Signing in…' : 'Sign in'}
        </button>

        {failed ? (
          <p className={styles.error} role="alert">
            {MESSAGES[failed]}
          </p>
        ) : ended ? (
          <p className={styles.notice} role="status">
            You've been signed out. Sign in again.
          </p>
        ) : null}

        <p className={styles.help}>No account? Ask a teammate to add you.</p>
      </form>
    </main>
  )
}

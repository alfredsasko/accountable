/** How this app signs in, from GET /api/config, read once. */

export type AuthConfig = { mode: 'supabase'; url: string; publishable_key: string } | { mode: 'test' }

let loading: Promise<AuthConfig> | null = null

/** The sign-in settings. A failed read isn't kept, so the next call tries again. */
export function getConfig(): Promise<AuthConfig> {
  loading ??= fetch('/api/config')
    .then((response) => {
      if (!response.ok) throw new Error(`GET /api/config answered ${response.status}`)
      return response.json() as Promise<AuthConfig>
    })
    .catch((error: unknown) => {
      loading = null
      throw error
    })
  return loading
}

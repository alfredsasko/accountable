/** A signed-in test session, as the test sign-in saves it in this browser. */
import { TEST_SESSION_KEY } from '@/features/auth/testClient'

export const JANE = { id: '00000000-0000-4000-8000-000000000001', email: 'jane.park@example.com', name: 'Jane Park' }

export function saveTestSession(user = JANE, token = 'jane-token') {
  localStorage.setItem(TEST_SESSION_KEY, JSON.stringify({ access_token: token, user }))
}

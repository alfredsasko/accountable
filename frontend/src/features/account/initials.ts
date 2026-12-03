/** One or two letters for the user menu button: the first letters of the first
 *  and last words of the name. An email counts only up to the @, and dots,
 *  dashes and underscores split words, so "jane.park@example.com" gives JP. */
export function initials(name: string): string {
  const words = name
    .split('@')[0]
    .split(/[\s._-]+/)
    .filter(Boolean)
  if (words.length === 0) return '?'
  const first = words[0][0]
  const last = words.length > 1 ? words[words.length - 1][0] : ''
  return (first + last).toUpperCase()
}

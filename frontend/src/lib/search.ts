/** Matches search text against what a row or card shows. Ignores case. */
export function matches(query: string, shown: Array<string | number | null | undefined>): boolean {
  const needle = query.trim().toLowerCase()
  if (!needle) return true
  return shown.some((text) => text !== null && text !== undefined && String(text).toLowerCase().includes(needle))
}

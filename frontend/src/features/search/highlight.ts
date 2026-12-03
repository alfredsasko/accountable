export type Part = { text: string; match: boolean }

/** Splits a name around the first part that matches the text, ignoring case, so
 *  the match can be shown in semibold. The text is plain: % and _ are characters. */
export function highlight(name: string, text: string): Part[] {
  const q = text.trim().toLowerCase()
  const at = q ? name.toLowerCase().indexOf(q) : -1
  if (at < 0) return [{ text: name, match: false }]
  const parts = [
    { text: name.slice(0, at), match: false },
    { text: name.slice(at, at + q.length), match: true },
    { text: name.slice(at + q.length), match: false },
  ]
  return parts.filter((part) => part.text)
}

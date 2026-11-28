/** How money, dates, percentages and counts are written (spec 1.7). */
import { format, parseISO } from 'date-fns'

const dollars = new Intl.NumberFormat('en-US', {
  style: 'currency',
  currency: 'USD',
  maximumFractionDigits: 0,
  minimumFractionDigits: 0,
})

/** $12,500 */
export function money(value: number): string {
  return dollars.format(value)
}

function trimmed(value: number): string {
  return value.toFixed(1).replace(/\.0$/, '')
}

/** For chart axes only: $150k, $1.2M */
export function moneyShort(value: number): string {
  if (Math.abs(value) >= 1_000_000) return `$${trimmed(value / 1_000_000)}M`
  if (Math.abs(value) >= 1_000) return `$${trimmed(value / 1_000)}k`
  return `$${value}`
}

/** 2026-11-19, from an API date or a Date */
export function formatDate(value: string | Date | null | undefined): string {
  if (!value) return ''
  if (typeof value === 'string') return value.slice(0, 10)
  return format(value, 'yyyy-MM-dd')
}

/** 2026-11-19 14:30, in local time on a 24-hour clock, from an API time */
export function formatDateTime(value: string | Date): string {
  const moment = typeof value === 'string' ? parseISO(value) : value
  return format(moment, 'yyyy-MM-dd HH:mm')
}

/** THURSDAY, from an API date */
export function weekday(value: string): string {
  return format(parseISO(value), 'EEEE').toUpperCase()
}

/** 25% */
export function percent(value: number | null | undefined): string {
  return value === null || value === undefined ? '–' : `${value}%`
}

/** "1 deal", "2 deals", "1 activity", "3 activities" */
export function count(n: number, singular: string, plural?: string): string {
  return `${n} ${n === 1 ? singular : (plural ?? `${singular}s`)}`
}

/** Days as "1 day" or "6 days" */
export function days(n: number): string {
  return count(n, 'day')
}

/** A website as a link: https:// is added when it's missing. */
export function websiteUrl(website: string): string {
  return /^https?:\/\//i.test(website) ? website : `https://${website}`
}

/** A website as shown, without the https:// */
export function websiteLabel(website: string): string {
  return website.replace(/^https?:\/\//i, '').replace(/\/$/, '')
}

/** Today's date in local time, as YYYY-MM-DD */
export function localIsoDate(moment: Date): string {
  return format(moment, 'yyyy-MM-dd')
}

/** A local date and time for <input type="datetime-local">, as YYYY-MM-DDTHH:mm */
export function localInputDateTime(moment: Date): string {
  return format(moment, "yyyy-MM-dd'T'HH:mm")
}

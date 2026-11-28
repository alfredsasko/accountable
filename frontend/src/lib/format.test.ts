import { describe, expect, it } from 'vitest'
import {
  count,
  formatDate,
  formatDateTime,
  money,
  moneyShort,
  percent,
  websiteLabel,
  websiteUrl,
  weekday,
} from '@/lib/format'

describe('format', () => {
  it('writes money in whole dollars', () => {
    expect(money(12_500)).toBe('$12,500')
    expect(money(0)).toBe('$0')
    expect(money(1_346_500)).toBe('$1,346,500')
  })

  it('shortens money for chart axes', () => {
    expect(moneyShort(150_000)).toBe('$150k')
    expect(moneyShort(1_200_000)).toBe('$1.2M')
    expect(moneyShort(2_000_000)).toBe('$2M')
    expect(moneyShort(12_500)).toBe('$12.5k')
    expect(moneyShort(0)).toBe('$0')
  })

  it('writes dates as YYYY-MM-DD', () => {
    expect(formatDate('2026-11-19')).toBe('2026-11-19')
    expect(formatDate(new Date(2026, 10, 19, 23, 59))).toBe('2026-11-19')
    expect(formatDate(null)).toBe('')
  })

  it('writes date and time on a 24-hour clock, in local time', () => {
    expect(formatDateTime(new Date(2026, 10, 19, 14, 30))).toBe('2026-11-19 14:30')
    const utc = new Date(Date.UTC(2026, 10, 19, 13, 30))
    expect(formatDateTime(utc.toISOString().replace('.000', ''))).toBe(formatDateTime(utc))
  })

  it('writes the weekday in capitals', () => {
    expect(weekday('2026-11-19')).toBe('THURSDAY')
  })

  it('writes percentages', () => {
    expect(percent(25)).toBe('25%')
    expect(percent(null)).toBe('–')
  })

  it('writes counts in singular and plural', () => {
    expect(count(1, 'deal')).toBe('1 deal')
    expect(count(2, 'deal')).toBe('2 deals')
    expect(count(0, 'deal')).toBe('0 deals')
    expect(count(3, 'activity', 'activities')).toBe('3 activities')
  })

  it('adds https:// to a website without it', () => {
    expect(websiteUrl('haldenfreight.example')).toBe('https://haldenfreight.example')
    expect(websiteUrl('www.brightwater.example')).toBe('https://www.brightwater.example')
    expect(websiteUrl('https://kestrel.example')).toBe('https://kestrel.example')
    expect(websiteUrl('http://old.example')).toBe('http://old.example')
    expect(websiteLabel('https://kestrel.example/')).toBe('kestrel.example')
  })
})

/// <reference types="node" />
// Read from disk: Vitest empties CSS imports, even with ?raw.
import { readFileSync, readdirSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'

const SRC = join(import.meta.dirname, '..')
const tokensCss = readFileSync(join(SRC, 'styles/tokens.css'), 'utf8')

type Mode = 'light' | 'dark'

/** The custom properties in one CSS block, such as `:root { --page: #f0f4f5; }`. */
function block(selector: string): Record<string, string> {
  const start = tokensCss.indexOf(`${selector} {`)
  if (start < 0) return {}
  const body = tokensCss.slice(start, tokensCss.indexOf('}', start))
  return Object.fromEntries([...body.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]))
}

const light = block(':root')
const dark = { ...light, ...block(":root[data-mode='dark']") }
const TOKENS: Record<Mode, Record<string, string>> = { light, dark }

/** A token's color as a hex value, following var() references. */
function color(mode: Mode, name: string): string {
  const value = TOKENS[mode][name]
  expect(value, `--${name} in ${mode} mode`).toBeDefined()
  const ref = value.match(/^var\(--([\w-]+)\)$/)
  return ref ? color(mode, ref[1]) : value
}

function luminance(hex: string): number {
  const [r, g, b] = [1, 3, 5].map((i) => {
    const c = parseInt(hex.slice(i, i + 2), 16) / 255
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (hi + 0.05) / (lo + 0.05)
}

// Every pair of text and the color behind it (spec 2.1), in both modes.
const TEXT_ON_SURFACES = [
  'ink',
  'ink-muted',
  'sea-green-text',
  'marigold-text',
  'coral-text',
  'cerulean-text',
  'raspberry-text',
]
const TEXT_ON_FILLS: [string, string][] = [
  ['won-text', 'won'],
  ['quiet-text', 'quiet'],
  ['white', 'cerulean-fill'],
  ['white', 'raspberry-fill'],
  ['midnight', 'sea-green'],
  ['midnight', 'marigold'],
  ['midnight', 'coral'],
]

describe.each<Mode>(['light', 'dark'])('%s mode text contrast', (mode) => {
  it.each(TEXT_ON_SURFACES.flatMap((text) => ['page', 'panel'].map((bg) => [text, bg])))(
    '--%s on --%s is at least 4.5:1',
    (text, bg) => {
      expect(contrast(color(mode, text), color(mode, bg))).toBeGreaterThanOrEqual(4.5)
    },
  )

  it.each(TEXT_ON_FILLS)('--%s on --%s is at least 4.5:1', (text, fill) => {
    expect(contrast(color(mode, text), color(mode, fill))).toBeGreaterThanOrEqual(4.5)
  })
})

describe('colors', () => {
  it('has the dark values from spec 2.1', () => {
    const expected = {
      page: '#04232e',
      panel: '#011a22',
      ink: '#cdd8db',
      'ink-muted': '#8fa7ae',
      'sea-green-text': '#06d6a0',
      'marigold-text': '#ffc145',
      'coral-text': '#f78c6b',
      'cerulean-text': '#5bbfe0',
      'raspberry-text': '#f47a96',
      won: '#cdd8db',
      'won-text': '#073b4c',
      quiet: '#3a5560',
      'quiet-text': '#cdd8db',
    }
    for (const [name, value] of Object.entries(expected)) expect(color('dark', name), `--${name}`).toBe(value)
  })

  it('keeps the fills the same in both modes, apart from Won and Lost', () => {
    for (const name of [
      'midnight',
      'sea-green',
      'marigold',
      'coral',
      'cerulean',
      'cerulean-fill',
      'raspberry',
      'raspberry-fill',
    ])
      expect(color('dark', name), `--${name}`).toBe(color('light', name))
  })

  it('are written only in tokens.css, so dark mode covers every one', () => {
    const files = readdirSync(SRC, { recursive: true, encoding: 'utf8' }).filter(
      (path) => /\.(css|tsx?)$/.test(path) && !/\.test\.tsx?$/.test(path) && !path.endsWith('tokens.css'),
    )
    expect(files.length).toBeGreaterThan(50)
    const found = files.flatMap((path) =>
      (readFileSync(join(SRC, path), 'utf8').match(/#[0-9a-fA-F]{3,8}\b|rgba?\(/g) ?? []).map((m) => `${path}: ${m}`),
    )
    expect(found).toEqual([])
  })
})

/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { MODE_KEY, currentMode, setMode } from '@/lib/mode'

const html = document.documentElement

afterEach(() => {
  vi.restoreAllMocks()
  localStorage.clear()
  delete html.dataset.mode
})

describe("index.html's script, which applies the saved mode before the page draws", () => {
  const page = readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8')
  const script = page.match(/<script>([\s\S]*?)<\/script>/)![1]
  const run = () => new Function(script)()

  it('starts light with nothing saved', () => {
    run()
    expect(currentMode()).toBe('light')
  })

  it('starts light with an unknown value saved', () => {
    localStorage.setItem(MODE_KEY, 'purple')
    run()
    expect(currentMode()).toBe('light')
  })

  it('starts dark when dark is saved, under the key mode.ts saves to', () => {
    setMode('dark')
    delete html.dataset.mode
    run()
    expect(currentMode()).toBe('dark')
  })

  it('stays light when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(run).not.toThrow()
    expect(currentMode()).toBe('light')
  })
})

describe('setMode', () => {
  it('switches to dark and saves it', () => {
    setMode('dark')
    expect(html).toHaveAttribute('data-mode', 'dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
    expect(currentMode()).toBe('dark')
  })

  it('switches back to light, leaving no attribute', () => {
    setMode('dark')
    setMode('light')
    expect(html).not.toHaveAttribute('data-mode')
    expect(localStorage.getItem(MODE_KEY)).toBe('light')
    expect(currentMode()).toBe('light')
  })

  it('still switches for the visit when storage is blocked', () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => setMode('dark')).not.toThrow()
    expect(currentMode()).toBe('dark')
  })
})

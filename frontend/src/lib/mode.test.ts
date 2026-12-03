/// <reference types="node" />
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const html = document.documentElement

/** A device whose light or dark setting the test can switch. */
function fakeDevice(dark: boolean) {
  const listeners = new Set<() => void>()
  const query = {
    get matches() {
      return dark
    },
    addEventListener: (_type: string, listener: () => void) => listeners.add(listener),
  }
  vi.stubGlobal(
    'matchMedia',
    vi.fn(() => query),
  )
  return {
    switchTo(next: 'light' | 'dark') {
      dark = next === 'dark'
      listeners.forEach((listener) => listener())
    },
  }
}

/** mode.ts as a fresh page loads it, so it picks up the fake device. */
async function loadMode() {
  vi.resetModules()
  return import('@/lib/mode')
}

beforeEach(() => fakeDevice(false))

afterEach(() => {
  vi.restoreAllMocks()
  vi.unstubAllGlobals()
  localStorage.clear()
  delete html.dataset.mode
})

describe("index.html's script, which applies the saved theme before the page draws", () => {
  const page = readFileSync(join(import.meta.dirname, '../../index.html'), 'utf8')
  const script = page.match(/<script>([\s\S]*?)<\/script>/)![1]
  const run = () => new Function(script)()

  it('starts light with nothing saved, or junk saved', async () => {
    const { currentMode, MODE_KEY } = await loadMode()
    run()
    expect(currentMode()).toBe('light')
    localStorage.setItem(MODE_KEY, 'purple')
    run()
    expect(currentMode()).toBe('light')
  })

  it('starts dark when Dark is saved, under the key mode.ts saves to', async () => {
    const { currentMode, setTheme } = await loadMode()
    setTheme('dark')
    delete html.dataset.mode
    run()
    expect(currentMode()).toBe('dark')
  })

  it('starts dark with System saved on a dark device, and light on a light one', async () => {
    const { currentMode, setTheme } = await loadMode()
    setTheme('system')
    run()
    expect(currentMode()).toBe('light')
    fakeDevice(true)
    run()
    expect(currentMode()).toBe('dark')
  })

  it('stays light when storage is blocked', async () => {
    const { currentMode } = await loadMode()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(run).not.toThrow()
    expect(currentMode()).toBe('light')
  })
})

describe('setTheme', () => {
  it('saves and applies Light, Dark and System', async () => {
    const { MODE_KEY, currentMode, currentTheme, setTheme } = await loadMode()
    setTheme('dark')
    expect(html).toHaveAttribute('data-mode', 'dark')
    expect(localStorage.getItem(MODE_KEY)).toBe('dark')
    expect(currentTheme()).toBe('dark')

    setTheme('light')
    expect(html).not.toHaveAttribute('data-mode')
    expect(localStorage.getItem(MODE_KEY)).toBe('light')
    expect(currentMode()).toBe('light')

    setTheme('system')
    expect(localStorage.getItem(MODE_KEY)).toBe('system')
    expect(currentTheme()).toBe('system')
    expect(currentMode()).toBe('light')
  })

  it('System follows the device, and switches when it changes', async () => {
    const device = fakeDevice(true)
    const { currentMode, setTheme } = await loadMode()
    setTheme('system')
    expect(currentMode()).toBe('dark')
    device.switchTo('light')
    expect(currentMode()).toBe('light')
    device.switchTo('dark')
    expect(currentMode()).toBe('dark')
  })

  it('a device change does nothing when Light or Dark is chosen', async () => {
    const device = fakeDevice(false)
    const { currentMode, setTheme } = await loadMode()
    setTheme('light')
    device.switchTo('dark')
    expect(currentMode()).toBe('light')
    setTheme('dark')
    device.switchTo('light')
    expect(currentMode()).toBe('dark')
  })

  it('reads choices saved before System existed, and treats junk as Light', async () => {
    localStorage.setItem('accountable-mode', 'dark')
    expect((await loadMode()).currentTheme()).toBe('dark')
    localStorage.setItem('accountable-mode', 'light')
    expect((await loadMode()).currentTheme()).toBe('light')
    localStorage.setItem('accountable-mode', 'purple')
    expect((await loadMode()).currentTheme()).toBe('light')
  })

  it('still switches for the visit when storage is blocked', async () => {
    const { currentMode, currentTheme, setTheme } = await loadMode()
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    expect(() => setTheme('dark')).not.toThrow()
    expect(currentMode()).toBe('dark')
    expect(currentTheme()).toBe('dark')
  })

  it('works on a browser with no matchMedia: System is light', async () => {
    vi.stubGlobal('matchMedia', undefined)
    const { currentMode, setTheme } = await loadMode()
    setTheme('system')
    expect(currentMode()).toBe('light')
  })
})

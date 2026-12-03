import { useSyncExternalStore } from 'react'

/** What's on screen */
export type Mode = 'light' | 'dark'
/** What the person chose in the user menu. System follows the device. */
export type Theme = 'light' | 'dark' | 'system'

// The key and values must match the script in index.html, which applies the
// saved theme before the page draws. Light and dark were the only values before
// System, so choices saved then still work.
export const MODE_KEY = 'accountable-mode'
const DARK_DEVICE = '(prefers-color-scheme: dark)'

const listeners = new Set<() => void>()
// The choice made on this visit, kept even when storage is blocked.
let chosen: Theme | null = null

function savedTheme(): Theme {
  try {
    const saved = localStorage.getItem(MODE_KEY)
    return saved === 'dark' || saved === 'system' ? saved : 'light'
  } catch {
    return 'light'
  }
}

function deviceIsDark(): boolean {
  return typeof window.matchMedia === 'function' && window.matchMedia(DARK_DEVICE).matches
}

function apply(theme: Theme) {
  if (theme === 'dark' || (theme === 'system' && deviceIsDark())) document.documentElement.dataset.mode = 'dark'
  else delete document.documentElement.dataset.mode
  listeners.forEach((listener) => listener())
}

/** The theme chosen in this browser: Light unless Dark or System was saved. */
export function currentTheme(): Theme {
  return chosen ?? savedTheme()
}

/** The mode the page shows now, from the attribute on <html>. */
export function currentMode(): Mode {
  return document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light'
}

/** Switches the whole app at once and remembers the choice in this browser. */
export function setTheme(theme: Theme) {
  chosen = theme
  try {
    localStorage.setItem(MODE_KEY, theme)
  } catch {
    // Storage blocked: the theme still applies for this visit.
  }
  apply(theme)
}

// While System is chosen, the page follows the device when it switches, without a reload.
if (typeof window.matchMedia === 'function') {
  window.matchMedia(DARK_DEVICE).addEventListener('change', () => {
    if (currentTheme() === 'system') apply('system')
  })
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The light or dark mode on screen, for things that draw their own colors, such as the messages. */
export function useMode(): Mode {
  return useSyncExternalStore(subscribe, currentMode)
}

/** The theme chosen, and a way to change it, for the user menu. */
export function useTheme(): [Theme, (theme: Theme) => void] {
  return [useSyncExternalStore(subscribe, currentTheme), setTheme]
}

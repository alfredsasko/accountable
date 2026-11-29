import { useSyncExternalStore } from 'react'

export type Mode = 'light' | 'dark'

// The key and values must match the script in index.html, which applies the
// saved mode before the page draws.
export const MODE_KEY = 'accountable-mode'

const listeners = new Set<() => void>()

/** The mode the page shows now, from the attribute on <html>. */
export function currentMode(): Mode {
  return document.documentElement.dataset.mode === 'dark' ? 'dark' : 'light'
}

/** Switches the whole app at once and remembers the choice in this browser. */
export function setMode(mode: Mode) {
  if (mode === 'dark') document.documentElement.dataset.mode = 'dark'
  else delete document.documentElement.dataset.mode
  try {
    localStorage.setItem(MODE_KEY, mode)
  } catch {
    // Storage blocked: the mode still applies for this visit.
  }
  listeners.forEach((listener) => listener())
}

function subscribe(listener: () => void) {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

/** The current mode and a way to change it, shared by the toggle and the messages. */
export function useMode(): [Mode, (mode: Mode) => void] {
  return [useSyncExternalStore(subscribe, currentMode), setMode]
}

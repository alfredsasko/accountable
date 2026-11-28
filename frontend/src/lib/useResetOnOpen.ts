import { useEffect, useEffectEvent, useRef } from 'react'

/** Fills a form when its dialog opens, and only then. A refetch while the
 *  dialog is open brings fresh objects, and must not wipe what's been typed. */
export function useResetOnOpen(open: boolean, reset: () => void) {
  const wasOpen = useRef(false)
  const onOpen = useEffectEvent(reset)
  useEffect(() => {
    if (open && !wasOpen.current) onOpen()
    wasOpen.current = open
  }, [open])
}

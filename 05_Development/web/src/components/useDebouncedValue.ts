import { useEffect, useState } from 'react'

export const SEARCH_DEBOUNCE_MS = 300

/**
 * The value, but only after it has stopped changing for `delay` ms (debounce): a search box calls the
 * back end once the user pauses typing, not on every key press.
 */
export function useDebouncedValue<T>(value: T, delay = SEARCH_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState(value)
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay)
    return () => clearTimeout(timer)
  }, [value, delay])
  return debounced
}

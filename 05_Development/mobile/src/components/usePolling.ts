import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { errorKey } from '../i18n/errors'

/**
 * Calls `fn` now and every `ms` milliseconds. `error` is the translated text of the last failure
 * (for example "the watch is not assigned"), or null after a success.
 */
export function usePolling<T>(fn: () => Promise<T>, ms = 3000) {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fnRef = useRef(fn)
  fnRef.current = fn

  const reload = useCallback(async () => {
    try {
      setData(await fnRef.current())
      setError(null)
    } catch (e) {
      setError(errorKey(e instanceof ApiError ? e.code : 'UNKNOWN_ERROR'))
    }
  }, [])

  useEffect(() => {
    void reload()
    const id = setInterval(reload, ms)
    return () => clearInterval(id)
  }, [reload, ms])

  return { data, error, reload }
}

import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '../api/client'
import { errorKey, useI18n } from '../i18n/context'

/**
 * Calls `fn` now and every `ms` milliseconds. `error` is the translated text of the last failure
 * (for example "the watch is not assigned"), or null after a success.
 */
export function usePolling<T>(fn: () => Promise<T>, ms = 3000) {
  const { t } = useI18n()
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const fnRef = useRef(fn)
  fnRef.current = fn

  const reload = useCallback(async () => {
    try {
      setData(await fnRef.current())
      setError(null)
    } catch (e) {
      setError(t(errorKey(e instanceof ApiError ? e.code : 'UNKNOWN_ERROR')))
    }
  }, [t])

  useEffect(() => {
    void reload()
    const id = setInterval(reload, ms)
    return () => clearInterval(id)
  }, [reload, ms])

  return { data, error, reload }
}

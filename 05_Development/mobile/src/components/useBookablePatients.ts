import { useCallback, useEffect, useState } from 'react'
import { fetchBookablePatients } from '../api/common/appointments'
import { ApiError } from '../api/client'
import type { BookablePatient } from '../types/appointment'

interface Loaded {
  patients: BookablePatient[]
  error: string | null
}

/**
 * Patients the user may book for: one for an elderly user, the linked patients for a family member.
 * `selected` is the patient asked for in the route, otherwise the first one.
 */
export function useBookablePatients(requestedId?: number) {
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [chosenId, setChosenId] = useState<number | undefined>(requestedId)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    let cancelled = false
    fetchBookablePatients()
      .then((patients) => !cancelled && setLoaded({ patients, error: null }))
      .catch((e: unknown) => {
        if (!cancelled) setLoaded({ patients: [], error: e instanceof ApiError ? e.code : 'UNKNOWN' })
      })
    return () => {
      cancelled = true
    }
  }, [attempt])

  const reload = useCallback(() => {
    setLoaded(null)
    setAttempt((n) => n + 1)
  }, [])

  const patients = loaded?.patients ?? []
  const selected = patients.find((p) => p.patientId === chosenId) ?? patients[0] ?? null

  return {
    loading: loaded === null,
    error: loaded?.error ?? null,
    patients,
    selected,
    select: setChosenId,
    reload,
  }
}

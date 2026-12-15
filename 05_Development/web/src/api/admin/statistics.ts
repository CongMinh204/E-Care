import { apiRequest } from '../client'

/** The five signs of the statistics screen (UC-50). The first two are suspicious, the others are changes. */
export type StatCategoryKey =
  | 'PASSWORD_GUESSING'
  | 'IP_MANY_ACCOUNTS'
  | 'ACCOUNT_LOCK_CHANGE'
  | 'PASSWORD_RESET'
  | 'DOCTOR_CHANGE'

export interface StatCategory {
  key: StatCategoryKey
  kind: 'SUSPICIOUS' | 'CHANGE'
  count: number
}

export interface StatCase {
  category: StatCategoryKey
  at: string
  logId: number | null
  action: string
  /** Who did a change (null for the failed-login signs). */
  actorName: string | null
  actorRole: string | null
  /** The account the case is about; null when the typed name matched no account or the case is about a patient. */
  accountId: number | null
  subjectName: string | null
  subjectPhone: string | null
  subjectRole: string | null
  knownAccount: boolean
  patientLabel: string | null
  ip: string | null
  /** Failures inside the window (password guessing, one IP). */
  count: number | null
  windowMinutes: number | null
  distinctAccounts: number | null
  loggedInAfter: boolean
  logText: string | null
}

export interface SuspiciousReport {
  from: string
  to: string
  total: number
  categories: StatCategory[]
  cases: StatCase[]
}

/** The unusual events of a period (dates are yyyy-mm-dd). */
export function fetchSuspicious(from: string, to: string): Promise<SuspiciousReport> {
  return apiRequest<SuspiciousReport>(`/api/v1/admin/statistics/suspicious?from=${from}&to=${to}`)
}

import { apiBlob, apiRequest } from '../client'

export interface AuditLogRow {
  logId: number
  createdAt: string
  /** Empty for a failed login with a phone/email that matches no account. */
  actorName: string | null
  actorPhone: string | null
  actorRole: string | null
  actionType: string
  targetEntity: string
  targetId: number | null
  /** Patient code and name when the target is a patient. */
  targetLabel: string | null
  result: 'SUCCESS' | 'FAILED'
  details: string | null
  ipAddress: string | null
  /** Masked text typed at login when there is no account. */
  attemptedIdentifier: string | null
  patientId: number | null
  /** Patient (code and name) whose data the entry touches. */
  patientLabel: string | null
  /** A doctor who is not responsible for the patient read the patient's data (BR-21). */
  notResponsible: boolean
}

export interface AuditLogPage {
  items: AuditLogRow[]
  page: number
  size: number
  totalElements: number
  totalPages: number
}

export interface AuditLogFilter {
  role: string
  /** One or several action codes separated by commas. */
  action: string
  from: string
  to: string
  q: string
  /** Patient code, name or phone. */
  patient: string
  /** Entries done by or done to this account. */
  accountId: string
  /** Only entries from this moment on (ISO date-time). */
  after: string
  ip: string
  notResponsible: boolean
}

export const EMPTY_FILTER: AuditLogFilter = {
  role: '', action: '', from: '', to: '', q: '', patient: '', accountId: '', after: '', ip: '', notResponsible: false,
}

export interface FailedLoginByAccount {
  accountId: number | null
  label: string
  knownAccount: boolean
  failures: number
  maxInWindow: number
  ips: string[]
  firstAt: string
  lastAt: string
  loginAfterAt: string | null
  loginAfterIp: string | null
  suspicious: boolean
}

export interface FailedLoginByIp {
  ip: string
  failures: number
  distinctAccounts: number
  maxInWindow: number
  lastAt: string
  suspicious: boolean
}

export interface FailedLoginSummary {
  accounts: FailedLoginByAccount[]
  ips: FailedLoginByIp[]
  windowMinutes: number
}

function query(filter: AuditLogFilter, extra: Record<string, string> = {}): string {
  const qs = new URLSearchParams(extra)
  if (filter.role) qs.set('role', filter.role)
  if (filter.action) qs.set('action', filter.action)
  if (filter.from) qs.set('from', filter.from)
  if (filter.to) qs.set('to', filter.to)
  if (filter.q.trim()) qs.set('q', filter.q.trim())
  if (filter.patient.trim()) qs.set('patient', filter.patient.trim())
  if (filter.accountId) qs.set('accountId', filter.accountId)
  if (filter.after) qs.set('after', filter.after)
  if (filter.ip.trim()) qs.set('ip', filter.ip.trim())
  if (filter.notResponsible) qs.set('notResponsible', 'true')
  return qs.toString()
}

export function fetchAuditLogs(filter: AuditLogFilter, page: number, size: number): Promise<AuditLogPage> {
  return apiRequest<AuditLogPage>(
    `/api/v1/admin/audit-logs?${query(filter, { page: String(page), size: String(size) })}`)
}

/** The action codes that appear in the log, only those done by this role when a role is given. */
export function fetchAuditActions(role = ''): Promise<string[]> {
  return apiRequest<string[]>(`/api/v1/admin/audit-logs/actions${role ? `?role=${encodeURIComponent(role)}` : ''}`)
}

export function fetchFailedLogins(from: string, to: string): Promise<FailedLoginSummary> {
  const qs = new URLSearchParams()
  if (from) qs.set('from', from)
  if (to) qs.set('to', to)
  return apiRequest<FailedLoginSummary>(`/api/v1/admin/audit-logs/failed-logins?${qs.toString()}`)
}

/** The CSV file of the lines the filter matches. */
export function exportAuditLogs(filter: AuditLogFilter): Promise<Blob> {
  return apiBlob(`/api/v1/admin/audit-logs/export?${query(filter)}`)
}

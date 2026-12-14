import { apiBlob, apiRequest } from '../client'

export interface AuditLogRow {
  logId: number
  createdAt: string
  actorName: string
  actorPhone: string
  actorRole: string
  actionType: string
  targetEntity: string
  targetId: number | null
  /** Patient code and name when the target is a patient. */
  targetLabel: string | null
  result: 'SUCCESS' | 'FAILED'
  details: string | null
  ipAddress: string | null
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
  action: string
  from: string
  to: string
  q: string
}

function query(filter: AuditLogFilter, extra: Record<string, string> = {}): string {
  const qs = new URLSearchParams(extra)
  if (filter.role) qs.set('role', filter.role)
  if (filter.action) qs.set('action', filter.action)
  if (filter.from) qs.set('from', filter.from)
  if (filter.to) qs.set('to', filter.to)
  if (filter.q.trim()) qs.set('q', filter.q.trim())
  return qs.toString()
}

export function fetchAuditLogs(filter: AuditLogFilter, page: number, size: number): Promise<AuditLogPage> {
  return apiRequest<AuditLogPage>(
    `/api/v1/admin/audit-logs?${query(filter, { page: String(page), size: String(size) })}`)
}

export function fetchAuditActions(): Promise<string[]> {
  return apiRequest<string[]>('/api/v1/admin/audit-logs/actions')
}

/** The CSV file of the lines the filter matches. */
export function exportAuditLogs(filter: AuditLogFilter): Promise<Blob> {
  return apiBlob(`/api/v1/admin/audit-logs/export?${query(filter)}`)
}

import { apiRequest } from '../client'

export interface TaskTypeCount {
  taskTypeId: number
  taskName: string
  count: number
}

export interface CaregiverStats {
  caregiverId: number
  caregiverName: string
  total: number
  completed: number
}

/** Service report (UC-49): caregiver services booked in a period. */
export interface OperationReportResponse {
  fromDate: string
  toDate: string
  totalTasks: number
  completedTasks: number
  cancelledTasks: number
  /** Not completed and not cancelled yet. */
  activeTasks: number
  /** Percent of completed services among the services that were not cancelled; null when there are none. */
  completionRate: number | null
  tasksByType: TaskTypeCount[]
  tasksByCaregiver: CaregiverStats[]
}

export function fetchOperationReport(from: string, to: string): Promise<OperationReportResponse> {
  const qs = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  return apiRequest<OperationReportResponse>(`/api/v1/staff/reports/operations${qs}`)
}

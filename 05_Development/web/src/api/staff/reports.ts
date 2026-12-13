import { apiRequest } from '../client'

export interface TaskTypeCount {
  taskTypeId: number
  taskName: string
  count: number
}

export interface DoctorAppointmentStats {
  doctorId: number
  doctorName: string
  total: number
  completed: number
  cancelled: number
}

export interface OperationReportResponse {
  fromDate: string
  toDate: string
  activePatients: number
  totalPatients: number
  caregiverTasksTotal: number
  nursingCareOrdersTotal: number
  alertsTotal: number
  unresolvedAlerts: number
  taskCompletionRate: number | null
  tasksByType: TaskTypeCount[]
  appointmentsByDoctor: DoctorAppointmentStats[]
}

export function fetchOperationReport(from: string, to: string): Promise<OperationReportResponse> {
  const qs = `?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}`
  return apiRequest<OperationReportResponse>(`/api/v1/staff/reports/operations${qs}`)
}

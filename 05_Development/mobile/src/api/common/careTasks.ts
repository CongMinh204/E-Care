import { apiRequest } from '../client'

export interface ActiveCaregiverTaskType {
  id: number
  code: string
  taskName: string
  description: string | null
  estimatedDurationMin: number
  hourlyRate: number
  isActive: boolean
}

export interface CareTaskItem {
  id: number
  patientId: number
  patientName: string
  patientCode: string
  patientAddress?: string | null
  caregiverTaskTypeId: number
  taskName: string
  estimatedDurationMin: number
  selectedServiceIds?: number[]
  selectedServices?: string[]
  hourlyRateTotal?: number
  durationHours?: number
  estimatedCost?: number
  requestedByUserId: number
  assignedCaregiverId: number | null
  assignedCaregiverName: string | null
  preferredStart: string
  preferredEnd: string
  requestNote: string | null
  status: 'Requested' | 'Assigned' | 'In Progress' | 'Completed' | 'Cancelled'
  checkInRequestedAt?: string | null
  checkInTime: string | null
  checkOutRequestedAt?: string | null
  checkOutTime: string | null
  isLate?: boolean
  lateMinutes?: number
  lateNotifiedAt?: string | null
  customerFeedbackType?: 'NOT_ARRIVED' | 'LATE' | 'QUALITY_ISSUE' | 'SATISFIED' | 'OTHER' | string | null
  customerFeedbackMessage?: string | null
  customerFeedbackAt?: string | null
  taskResult: string | null
  observations: string | null
  optionalMeasurements: string | null
}

export interface CreateCareTaskBody {
  patientId?: number
  caregiverTaskTypeId?: number
  caregiverTaskTypeIds?: number[]
  preferredStart: string
  preferredEnd?: string
  requestNote?: string
}

export interface NextAvailablePayload {
  nextAvailableInMinutes: number | null
  nextAvailableAt: string | null
}

export function fetchActiveTaskTypes(): Promise<ActiveCaregiverTaskType[]> {
  return apiRequest<ActiveCaregiverTaskType[]>('/api/v1/caregiver-task-types/active')
}

export function fetchCareTasks(patientId?: number): Promise<CareTaskItem[]> {
  const qs = patientId != null ? `?patientId=${patientId}` : ''
  return apiRequest<CareTaskItem[]>(`/api/v1/care-tasks${qs}`)
}

export function createCareTask(body: CreateCareTaskBody): Promise<CareTaskItem> {
  return apiRequest<CareTaskItem>('/api/v1/care-tasks', {
    method: 'POST',
    body,
  })
}

export function cancelCareTask(id: number): Promise<CareTaskItem> {
  return apiRequest<CareTaskItem>(`/api/v1/care-tasks/${id}/cancel`, {
    method: 'POST',
  })
}

export type CareTaskFeedbackType = 'NOT_ARRIVED' | 'LATE' | 'QUALITY_ISSUE' | 'SATISFIED' | 'OTHER'

export function submitCareTaskFeedback(
  id: number,
  body: { feedbackType: CareTaskFeedbackType; message?: string },
): Promise<CareTaskItem> {
  return apiRequest<CareTaskItem>(`/api/v1/care-tasks/${id}/feedback`, {
    method: 'POST',
    body,
  })
}

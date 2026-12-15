import { apiRequest } from '../client'
import type { CareTaskItem } from '../common/careTasks'

export interface ContactPerson {
  name: string
  phone: string | null
  roleLabel: string
}

export interface CaregiverTaskDetail {
  id: number
  patientId: number
  patientName: string
  patientCode: string
  patientAge: number | null
  patientAddress: string | null
  patientPhone?: string | null
  requesterName?: string | null
  requesterPhone?: string | null
  familyContacts?: ContactPerson[]
  allergies: string | null
  activeChronicConditions: string[]
  caregiverTaskTypeId: number
  taskName: string
  estimatedDurationMin: number
  selectedServiceIds?: number[]
  selectedServices?: string[]
  hourlyRateTotal?: number
  durationHours?: number
  estimatedCost?: number
  assignedCaregiverId: number | null
  assignedCaregiverName: string | null
  preferredStart: string
  preferredEnd: string
  requestNote: string | null
  status: CareTaskItem['status']
  checkInRequestedAt?: string | null
  checkInTime: string | null
  checkOutRequestedAt?: string | null
  checkOutTime: string | null
  taskResult: string | null
  observations: string | null
  optionalMeasurements: string | null
}

export interface SaveCareTaskResultBody {
  taskResult: string
  observations?: string
  optionalMeasurements?: string
}

export function fetchCaregiverTasks(tab: 'active' | 'completed'): Promise<CareTaskItem[]> {
  return apiRequest<CareTaskItem[]>(`/api/v1/caregiver/tasks?tab=${tab}`)
}

export function fetchCaregiverTaskDetail(id: number): Promise<CaregiverTaskDetail> {
  return apiRequest<CaregiverTaskDetail>(`/api/v1/caregiver/tasks/${id}`)
}

export function checkInCaregiverTask(id: number): Promise<CaregiverTaskDetail> {
  return apiRequest<CaregiverTaskDetail>(`/api/v1/caregiver/tasks/${id}/check-in`, {
    method: 'POST',
  })
}

export function saveCaregiverTaskResult(
  id: number,
  body: SaveCareTaskResultBody,
): Promise<CaregiverTaskDetail> {
  return apiRequest<CaregiverTaskDetail>(`/api/v1/caregiver/tasks/${id}/result`, {
    method: 'PUT',
    body,
  })
}

export function checkOutCaregiverTask(id: number): Promise<CaregiverTaskDetail> {
  return apiRequest<CaregiverTaskDetail>(`/api/v1/caregiver/tasks/${id}/check-out`, {
    method: 'POST',
  })
}

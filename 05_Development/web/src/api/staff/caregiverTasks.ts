import { apiRequest } from '../client'

export type CareTaskStatus = 'Requested' | 'Assigned' | 'In Progress' | 'Completed' | 'Cancelled'

export interface StaffCareTaskItem {
  id: number
  patientId: number
  patientName: string
  patientCode: string
  patientAddress: string | null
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
  status: CareTaskStatus
  checkInTime: string | null
  checkOutTime: string | null
  taskResult: string | null
  observations: string | null
  optionalMeasurements: string | null
}

export interface StaffCareTaskListResponse {
  assignedCount: number
  inProgressCount: number
  completedTodayCount: number
  items: StaffCareTaskItem[]
}

export interface StaffCareTaskDetail extends StaffCareTaskItem {
  patientAge: number | null
  allergies: string | null
  activeChronicConditions: string[]
}

export function listStaffCaregiverTasks(params?: {
  status?: string
  search?: string
}): Promise<StaffCareTaskListResponse> {
  const sp = new URLSearchParams()
  if (params?.status) sp.set('status', params.status)
  if (params?.search?.trim()) sp.set('search', params.search.trim())
  const qs = sp.toString() ? `?${sp.toString()}` : ''
  return apiRequest<StaffCareTaskListResponse>(`/api/v1/staff/caregiver-tasks${qs}`)
}

export function getStaffCaregiverTaskDetail(id: number): Promise<StaffCareTaskDetail> {
  return apiRequest<StaffCareTaskDetail>(`/api/v1/staff/caregiver-tasks/${id}`)
}

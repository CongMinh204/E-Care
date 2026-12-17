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
  assignedCaregiverPhone?: string | null
  preferredStart: string
  preferredEnd: string
  requestNote: string | null
  status: CareTaskStatus
  checkInTime: string | null
  checkOutTime: string | null
  isLate?: boolean
  lateMinutes?: number
  lateNotifiedAt?: string | null
  customerFeedbackType?: string | null
  customerFeedbackMessage?: string | null
  customerFeedbackAt?: string | null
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

export interface ContactPerson {
  name: string
  phone: string | null
  roleLabel: string
}

export interface StaffCareTaskDetail extends StaffCareTaskItem {
  patientAge: number | null
  patientPhone?: string | null
  requesterName?: string | null
  requesterPhone?: string | null
  familyContacts?: ContactPerson[]
  allergies: string | null
  activeChronicConditions: string[]
}

export interface NotifyLateArrivalPayload {
  etaMinutes?: number
  note?: string
}

export interface AvailableCaregiverOption {
  caregiverId: number
  fullName: string
  phone: string | null
  openTasksOnDate: number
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

export function notifyStaffCaregiverLate(
  id: number,
  body: NotifyLateArrivalPayload,
): Promise<StaffCareTaskDetail> {
  return apiRequest<StaffCareTaskDetail>(`/api/v1/staff/caregiver-tasks/${id}/notify-late`, {
    method: 'POST',
    body,
  })
}

export function listAvailableCaregiversForTask(id: number): Promise<AvailableCaregiverOption[]> {
  return apiRequest<AvailableCaregiverOption[]>(`/api/v1/staff/caregiver-tasks/${id}/available-caregivers`)
}

export function reassignStaffCaregiverTask(
  id: number,
  body: { caregiverId: number; reason?: string },
): Promise<StaffCareTaskDetail> {
  return apiRequest<StaffCareTaskDetail>(`/api/v1/staff/caregiver-tasks/${id}/reassign`, {
    method: 'POST',
    body,
  })
}

export function cancelStaffCaregiverTask(
  id: number,
  body: { reason: string },
): Promise<StaffCareTaskDetail> {
  return apiRequest<StaffCareTaskDetail>(`/api/v1/staff/caregiver-tasks/${id}/cancel`, {
    method: 'POST',
    body,
  })
}

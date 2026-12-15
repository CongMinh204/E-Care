import { apiRequest } from '../client'

export interface CaregiverTaskTypeItem {
  id: number
  code: string
  taskName: string
  description: string | null
  estimatedDurationMin: number
  hourlyRate: number
  isActive: boolean
}

export interface CreateCaregiverTaskTypePayload {
  taskName: string
  description: string | null
  estimatedDurationMin: number
  hourlyRate: number
}

export interface UpdateCaregiverTaskTypePayload extends CreateCaregiverTaskTypePayload {
  isActive: boolean
}

export function listTaskCatalog(search?: string): Promise<CaregiverTaskTypeItem[]> {
  const qs = search?.trim() ? `?search=${encodeURIComponent(search.trim())}` : ''
  return apiRequest<CaregiverTaskTypeItem[]>(`/api/v1/staff/caregiver-task-types${qs}`)
}

export function createTaskCatalogItem(
  payload: CreateCaregiverTaskTypePayload,
): Promise<CaregiverTaskTypeItem> {
  return apiRequest<CaregiverTaskTypeItem>('/api/v1/staff/caregiver-task-types', {
    method: 'POST',
    body: payload,
  })
}

export function updateTaskCatalogItem(
  id: number,
  payload: UpdateCaregiverTaskTypePayload,
): Promise<CaregiverTaskTypeItem> {
  return apiRequest<CaregiverTaskTypeItem>(`/api/v1/staff/caregiver-task-types/${id}`, {
    method: 'PUT',
    body: payload,
  })
}

export function deleteTaskCatalogItem(id: number): Promise<void> {
  return apiRequest<void>(`/api/v1/staff/caregiver-task-types/${id}`, {
    method: 'DELETE',
  })
}

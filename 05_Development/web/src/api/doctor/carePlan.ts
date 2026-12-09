import { apiRequest } from '../client'
import type { CarePlan, CreateCarePlanRequest, UpdateCarePlanRequest } from '../../types/clinical'

export function fetchCarePlans(patientId: string) {
  return apiRequest<CarePlan[]>(`/api/v1/patients/${patientId}/care-plans`)
}

export function createCarePlan(patientId: string, body: CreateCarePlanRequest) {
  return apiRequest<CarePlan>(`/api/v1/patients/${patientId}/care-plans`, { method: 'POST', body })
}

export function updateCarePlan(carePlanId: number, body: UpdateCarePlanRequest) {
  return apiRequest<CarePlan>(`/api/v1/care-plans/${carePlanId}`, { method: 'PUT', body })
}

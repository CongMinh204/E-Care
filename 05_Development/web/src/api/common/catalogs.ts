import type { CaregiverTaskTypeOption } from '../../types/appointment'
import { apiRequest } from '../client'

/** Active caregiver services of the catalog (any logged-in role). */
export function fetchCaregiverTaskTypes(): Promise<CaregiverTaskTypeOption[]> {
  return apiRequest<CaregiverTaskTypeOption[]>('/api/v1/caregiver-task-types')
}

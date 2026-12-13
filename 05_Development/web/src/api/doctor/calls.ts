import { apiRequest } from '../client'

export function startPatientCall(patientId: number) {
  return apiRequest<{ token: string; userId: string; to: string }>(
    `/api/v1/doctor/patients/${patientId}/calls`, { method: 'POST' },
  )
}

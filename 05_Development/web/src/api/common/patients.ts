import { apiRequest } from '../client'
import type { PatientProfile, PatientSummary } from '../../types/clinical'

export function fetchPatients(search = '', status = '') {
  return apiRequest<PatientSummary[]>(`/api/v1/patients?search=${search}&status=${status}`)
}

export function fetchPatientProfile(patientId: string) {
  return apiRequest<PatientProfile>(`/api/v1/patients/${patientId}`)
}

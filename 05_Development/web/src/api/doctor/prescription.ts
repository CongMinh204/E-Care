import { apiRequest } from '../client'
import type {
  CreatePrescriptionRequest,
  MedicationAdherence,
  MedicineOption,
  Prescription,
  UpdatePrescriptionRequest,
} from '../../types/clinical'

export function fetchPrescriptions(patientId: string) {
  return apiRequest<Prescription[]>(`/api/v1/patients/${patientId}/prescriptions`)
}

export function fetchPrescription(prescriptionId: number) {
  return apiRequest<Prescription>(`/api/v1/prescriptions/${prescriptionId}`)
}

export function createPrescription(body: CreatePrescriptionRequest) {
  return apiRequest<Prescription>('/api/v1/prescriptions', { method: 'POST', body })
}

export function updatePrescription(prescriptionId: number, body: UpdatePrescriptionRequest) {
  return apiRequest<Prescription>(`/api/v1/prescriptions/${prescriptionId}`, { method: 'PUT', body })
}

export function stopPrescription(prescriptionId: number) {
  return apiRequest<Prescription>(`/api/v1/prescriptions/${prescriptionId}/stop`, { method: 'PATCH' })
}

export function fetchMedicationAdherence(patientId: string, from = '', to = '') {
  return apiRequest<MedicationAdherence>(`/api/v1/patients/${patientId}/medication-adherence?from=${from}&to=${to}`)
}

export function fetchMedicines(q = '') {
  const qs = q.trim() ? `?q=${encodeURIComponent(q.trim())}` : ''
  return apiRequest<MedicineOption[]>(`/api/v1/medicines${qs}`)
}

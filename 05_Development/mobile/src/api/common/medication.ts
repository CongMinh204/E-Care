import { apiRequest } from '../client'

export interface MedicationDose {
  doseId: number
  patientId: number
  scheduledAt: string
  status: 'Pending' | 'Taken' | 'Missed'
  medicineName?: string | null
  dosage?: string | null
  unit?: string | null
  instructions?: string | null
}

export function fetchMedicationDoses(patientId: number, from: string, to: string) {
  const query = new URLSearchParams({ from, to })
  return apiRequest<MedicationDose[]>(`/api/v1/patients/${patientId}/medication-doses?${query}`)
}

export function confirmMedicationDose(doseId: number) {
  return apiRequest<MedicationDose>(`/api/v1/medication-doses/${doseId}/confirm`, { method: 'POST' })
}

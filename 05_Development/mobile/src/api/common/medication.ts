import { apiRequest } from '../client'

export interface MedicationDose {
  doseId: number
  prescriptionId?: number | null
  prescriptionItemId?: number | null
  patientId: number
  scheduledAt: string
  status: 'Pending' | 'Taken' | 'Missed'
  medicineName?: string | null
  viName?: string | null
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

export interface Prescription {
  prescriptionId: number
  doctorName?: string | null
  startDate: string
  endDate?: string | null
  status: 'Active' | 'Completed' | 'Cancelled'
  notes?: string | null
  items: {
    itemId: number
    current: boolean
    medicineName: string
    viName?: string | null
    dosage: string
    unit: string
    scheduleTimes: string
    durationDays: number
    instructions?: string | null
  }[]
}

export interface MedicationAdherence {
  takenDoses: number
  missedDoses: number
  adherenceRate: number
}

export function fetchPrescriptions(patientId: number) {
  return apiRequest<Prescription[]>(`/api/v1/patients/${patientId}/prescriptions`)
}

export function fetchMedicationAdherence(patientId: number, from: string, to: string) {
  const query = new URLSearchParams({ from, to })
  return apiRequest<MedicationAdherence>(`/api/v1/patients/${patientId}/medication-adherence?${query}`)
}

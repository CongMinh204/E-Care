import { apiRequest } from '../client'

/** One patient of the threshold screen (DR_CauHinhNguong, UC-17). `deviceUid` is null when no watch is worn. */
export interface PatientThresholds {
  patientId: number
  patientCode: string
  fullName: string
  age: number | null
  deviceUid: string | null
  heartRateLow: number
  heartRateHigh: number
  spo2Low: number
  /** False while the defaults are used (the doctor has set nothing). */
  personal: boolean
}

export interface ThresholdValues {
  heartRateLow: number
  heartRateHigh: number
  spo2Low: number
}

export function fetchThresholdPatients() {
  return apiRequest<PatientThresholds[]>('/api/v1/doctor/thresholds')
}

export function fetchPatientThresholds(patientId: number) {
  return apiRequest<PatientThresholds>(`/api/v1/doctor/thresholds/${String(patientId)}`)
}

export function savePatientThresholds(patientId: number, values: ThresholdValues) {
  return apiRequest<PatientThresholds>(`/api/v1/doctor/thresholds/${String(patientId)}`, {
    method: 'PUT',
    body: values,
  })
}

/** Removes the personal thresholds: the defaults apply again. */
export function resetPatientThresholds(patientId: number) {
  return apiRequest<PatientThresholds>(`/api/v1/doctor/thresholds/${String(patientId)}`, { method: 'DELETE' })
}

import { apiBlob, apiRequest } from '../client'
import type {
  ChronicCondition,
  CreateChronicConditionRequest,
  LatestVitals,
  MedicalRecord,
  UpdateChronicConditionRequest,
  UpdateMedicalRecordRequest,
} from '../../types/clinical'

export async function fetchLatestVitals(patientId: string): Promise<LatestVitals | null> {
  const reading = await apiRequest<LatestVitals | null>(
    `/api/v1/patients/${encodeURIComponent(patientId)}/vitals/latest`,
  )
  return reading ?? null
}

export function fetchMedicalRecord(patientId: string) {
  return apiRequest<MedicalRecord>(`/api/v1/patients/${patientId}/medical-record`)
}

export async function fetchLatestExamVitals(patientId: string): Promise<LatestVitals | null> {
  const reading = await apiRequest<LatestVitals | null>(
    `/api/v1/patients/${encodeURIComponent(patientId)}/vitals/latest-exam`,
  )
  return reading ?? null
}

export function fetchMedicalRecordPdf(patientId: string): Promise<Blob> {
  return apiBlob(`/api/v1/patients/${encodeURIComponent(patientId)}/medical-record.pdf`)
}

export async function openMedicalRecordPdf(patientId: string): Promise<void> {
  const tab = window.open('', '_blank')
  if (tab) tab.opener = null
  try {
    const url = URL.createObjectURL(await fetchMedicalRecordPdf(patientId))
    if (tab) {
      tab.location.href = url
    } else {
      const link = document.createElement('a')
      link.href = url
      link.download = `benh-an-ngoai-tru-${patientId}.pdf`
      link.click()
    }
    setTimeout(() => URL.revokeObjectURL(url), 60_000)
  } catch (error) {
    tab?.close()
    throw error
  }
}

export function updateMedicalRecord(patientId: string, body: UpdateMedicalRecordRequest) {
  return apiRequest<MedicalRecord>(`/api/v1/patients/${patientId}/medical-record`, { method: 'PUT', body })
}

export function addChronicCondition(patientId: string, body: CreateChronicConditionRequest) {
  return apiRequest<ChronicCondition>(`/api/v1/patients/${patientId}/chronic-conditions`, { method: 'POST', body })
}

export function updateChronicCondition(conditionId: number, body: UpdateChronicConditionRequest) {
  return apiRequest<ChronicCondition>(`/api/v1/chronic-conditions/${conditionId}`, { method: 'PUT', body })
}

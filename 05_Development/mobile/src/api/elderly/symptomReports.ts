/** UC-44 Report Symptom and UC-46 Symptom History of the elderly user. */
import { apiRequest } from '../client'

export type SymptomSeverity = 'MILD' | 'MODERATE' | 'SEVERE'

export type SymptomReport = {
  id: number
  symptoms: string[]
  severity: SymptomSeverity
  dangerous: boolean
  note: string
  createdAt: string
  status: 'SENT' | 'REPLIED'
  reply: { doctor: string; message: string; at: string } | null
}

export type NewSymptomReport = {
  symptoms: string[]
  severity: SymptomSeverity
  dangerous: boolean
  note: string
}

export function fetchSymptomReports(): Promise<SymptomReport[]> {
  return apiRequest<SymptomReport[]>('/api/v1/symptom-reports')
}

export function sendSymptomReport(report: NewSymptomReport): Promise<SymptomReport> {
  return apiRequest<SymptomReport>('/api/v1/symptom-reports', { method: 'POST', body: report })
}

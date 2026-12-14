import { apiRequest } from '../client'
import type { AlertStatus, DoctorAlert, Severity } from './doctorApi'

export interface DoctorPatientSummary {
  patientId: number
  patientCode: string
  fullName?: string | null
  phone?: string | null
  gender: string | null
  age?: number | null
  activeConditions: string[]
  lastCompletedAt?: string | null
  lastCompletedAppointmentId?: number
  review?: PatientReview
  nextBookedAt?: string | null
  hasBookedToday: boolean
  hasCriticalAlert: boolean
  hasWarningAlert: boolean
  hasOpenAlert: boolean
  hasAcknowledgedAlert: boolean
  waitingScheduledAt?: string | null
}

interface PatientAlertDto {
  alertId: number
  patientId: number
  patientCode: string
  patientName?: string | null
  title: string
  message?: string | null
  severity: 'Critical' | 'Warning'
  state: 'Open' | 'Acknowledged' | 'Resolved'
  triggeredAt: string
  resolutionNote?: string | null
}

const SEVERITY: Record<PatientAlertDto['severity'], Severity> = {
  Critical: 'CRITICAL', Warning: 'WARNING',
}
const STATE: Record<PatientAlertDto['state'], AlertStatus> = {
  Open: 'OPEN', Acknowledged: 'ACKNOWLEDGED', Resolved: 'RESOLVED',
}

function toDoctorAlert(alert: PatientAlertDto): DoctorAlert {
  return {
    id: alert.alertId,
    patient: { id: String(alert.patientId), code: alert.patientCode, name: alert.patientName ?? alert.patientCode },
    title: alert.title,
    at: alert.triggeredAt,
    severity: SEVERITY[alert.severity],
    status: STATE[alert.state],
    facts: [{ kind: 'reading', label: 'Chi tiết', value: alert.message ?? 'Chưa ghi nhận' }],
    note: alert.resolutionNote ?? '',
  }
}

export function fetchDoctorPatients() {
  return apiRequest<DoctorPatientSummary[]>('/api/v1/doctor/patients')
}

export async function fetchPatientAlerts(patientId: string): Promise<DoctorAlert[]> {
  const alerts = await apiRequest<PatientAlertDto[]>(
    `/api/v1/doctor/patients/${encodeURIComponent(patientId)}/alerts`,
  )
  return alerts.map(alert => toDoctorAlert(alert))
}

export async function fetchPatientAlert(patientId: string, alertId: number): Promise<DoctorAlert> {
  const alert = await apiRequest<PatientAlertDto>(
    `/api/v1/doctor/patients/${encodeURIComponent(patientId)}/alerts/${alertId}`,
  )
  return toDoctorAlert(alert)
}

export async function acknowledgePatientAlert(patientId: string, alertId: number): Promise<DoctorAlert> {
  const alert = await apiRequest<PatientAlertDto>(
    `/api/v1/doctor/patients/${encodeURIComponent(patientId)}/alerts/${alertId}/acknowledge`, { method: 'POST' },
  )
  return toDoctorAlert(alert)
}

export async function resolvePatientAlert(patientId: string, alertId: number, note: string): Promise<DoctorAlert> {
  const alert = await apiRequest<PatientAlertDto>(
    `/api/v1/doctor/patients/${encodeURIComponent(patientId)}/alerts/${alertId}/resolve`,
    { method: 'POST', body: { note: note.trim() } },
  )
  return toDoctorAlert(alert)
}

export interface PatientReview {
  reviewId: number
  version: number
  appointmentId: number
  visitAt: string
  pinnedAt: string
  note?: string
  completedAt?: string
}

export type ReviewAction = 'save' | 'complete' | 'reopen' | 'remove'

export async function updatePatientReview(patient: DoctorPatientSummary, action: ReviewAction, note?: string) {
  const path = `/api/v1/doctor/patients/${patient.patientId}/review`
  const review = patient.review
  const reference = review && { reviewId: review.reviewId, version: review.version }
  if (action === 'save') {
    const appointmentId = review?.appointmentId ?? patient.lastCompletedAppointmentId
    return apiRequest<PatientReview>(path, { method: 'PUT', body: { appointmentId, note, ...reference } })
  }
  if (!reference) throw new Error('Missing review')
  if (action === 'remove') {
    await apiRequest(`${path}?reviewId=${reference.reviewId}&version=${reference.version}`, { method: 'DELETE' })
    return undefined
  }
  return apiRequest<PatientReview>(`${path}/${action}`, { method: 'POST', body: reference })
}

export function sendAppointmentReminder(patientId: number, date: string, bookedAt: string | null, note: string) {
  return apiRequest<{ notificationId: number; content: string }>(
    `/api/v1/doctor/patients/${patientId}/appointment-reminders`,
    { method: 'POST', body: { date, bookedAt, note: note.trim() } },
  )
}

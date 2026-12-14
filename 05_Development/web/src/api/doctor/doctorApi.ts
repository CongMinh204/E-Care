// Data for the doctor's patient, alert, symptom report and vitals screens.
// Patients: /api/v1/patients. Alerts and vitals: the watch board (/api/v1/watch/**),
// which is assigned to one patient. Symptom reports: /api/v1/symptom-reports.
import { ApiError, apiRequest } from '../client'

export type PatientRef = { id: string; name: string; code: string }
export type DoctorPatient = PatientRef & {
  gender: 'Nữ' | 'Nam'
  age: number | null
  doctor: string
  phone: string | null
  relativeName: string | null
  relativePhone: string | null
  /** Open alerts of the watch; 0 when the patient has no watch. */
  openAlerts: number
}

export type Severity = 'CRITICAL' | 'WARNING'
export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'
export type AlertFact = { kind: 'reading' | 'threshold'; label: string; value: string }
export type DoctorAlert = {
  id: number
  patient: PatientRef
  title: string
  at: string // ISO
  severity: Severity
  status: AlertStatus
  facts: AlertFact[]
  note: string
}

export type SymptomSeverity = 'MILD' | 'MODERATE' | 'SEVERE'
export type SymptomReportItem = {
  id: number
  patient: PatientRef
  symptoms: string[]
  severity: SymptomSeverity
  dangerous: boolean
  note: string
  createdAt: string // ISO
  status: 'SENT' | 'REPLIED'
  reply: { doctor: string; message: string; at: string } | null
}

export type VitalReading = { t: number; hr: number; spo2: number; source: 'WATCH' }

// ---------- Back-end shapes ----------
interface PatientSummaryDto {
  patientId: number
  patientCode: string
  fullName: string
  dateOfBirth: string | null
  gender: string | null
  phone?: string | null
  phoneNumber?: string | null
  patientPhone?: string | null
  contactPhone?: string | null
  emergencyContact?: string | null
  emergency_contact?: string | null
  relativeName?: string | null
  relativeFullName?: string | null
  familyMemberName?: string | null
  family_member_name?: string | null
  emergencyContactName?: string | null
  guardianName?: string | null
  relativePhone?: string | null
  relative_phone?: string | null
  familyPhone?: string | null
  family_phone?: string | null
  familyMemberPhone?: string | null
  family_member_phone?: string | null
  emergencyPhone?: string | null
  emergencyContactPhone?: string | null
  guardianPhone?: string | null
}
interface PatientProfileDto extends PatientSummaryDto {
  responsibleDoctorName: string | null
}
interface WatchDashboardDto {
  patient: { patientId: number; patientCode: string; name: string; age: number | null }
  online: boolean
  fingerOn: boolean
  updatedAt: number | null
  heartRate: { value: number }
  spo2: { value: number }
  openAlertCount: number
}
interface LiveAlertDto {
  id: number
  type: string
  title: string
  severity: Severity
  message: string
  status: AlertStatus
  createdAt: string
  note: string | null
}
interface VitalHistoryDto {
  points: { t: number; v: number }[]
}
interface SymptomReportDto extends Omit<SymptomReportItem, 'patient' | 'note'> {
  patientId: number
  patientCode: string | null
  patientName: string | null
  note: string | null
}

// ---------- Helpers ----------
function ageOf(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null
  const dob = new Date(dateOfBirth)
  const now = new Date()
  let age = now.getFullYear() - dob.getFullYear()
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) age--
  return age
}

function genderOf(gender: string | null): 'Nữ' | 'Nam' {
  const g = (gender ?? '').trim().toLowerCase()
  return g.startsWith('f') || g === 'nữ' || g === 'nu' ? 'Nữ' : 'Nam'
}

function cleanText(value?: string | null): string | null {
  const trimmed = (value ?? '').trim()
  return trimmed.length > 0 ? trimmed : null
}

function extractPhone(value?: string | null): string | null {
  const trimmed = (value ?? '').trim()
  if (!trimmed) return null
  const match = trimmed.match(/(\+?\d[\d\s.-]{6,15}\d|\d{3,15})/)
  return match ? match[1].replace(/[\s.-]/g, '') : trimmed
}

/** The watch dashboard, or null when the watch is not assigned or belongs to a patient the caller cannot see. */
async function watchDashboard(): Promise<WatchDashboardDto | null> {
  try {
    return await apiRequest<WatchDashboardDto>('/api/v1/watch/dashboard')
  } catch (err) {
    if (err instanceof ApiError && (err.code === 'DEVICE_NOT_ASSIGNED' || err.code === 'FORBIDDEN')) return null
    throw err
  }
}

const toDoctorPatient = (p: PatientSummaryDto, doctor: string, openAlerts: number): DoctorPatient => ({
  id: String(p.patientId),
  name: p.fullName,
  code: p.patientCode,
  gender: genderOf(p.gender),
  age: ageOf(p.dateOfBirth),
  doctor,
  phone: cleanText(p.phone ?? p.phoneNumber ?? p.patientPhone ?? p.contactPhone),
  relativeName: cleanText(
    p.relativeName ??
      p.relativeFullName ??
      p.familyMemberName ??
      p.family_member_name ??
      p.emergencyContactName ??
      p.guardianName,
  ),
  relativePhone: extractPhone(
    p.relativePhone ??
      p.relative_phone ??
      p.familyPhone ??
      p.family_phone ??
      p.familyMemberPhone ??
      p.family_member_phone ??
      p.emergencyPhone ??
      p.emergencyContactPhone ??
      p.guardianPhone ??
      p.emergencyContact ??
      p.emergency_contact,
  ),
  openAlerts,
})

const alertsOf = (watch: WatchDashboardDto, list: LiveAlertDto[]): DoctorAlert[] => {
  const patient = { id: String(watch.patient.patientId), name: watch.patient.name, code: watch.patient.patientCode }
  return list.map((a) => ({
    id: a.id,
    patient,
    title: a.title,
    at: a.createdAt,
    severity: a.severity,
    status: a.status,
    note: a.note ?? '',
    facts: [
      { kind: 'reading', label: 'Chi tiết', value: a.message },
      { kind: 'threshold', label: 'Nguồn', value: 'Cảnh báo đã lưu' },
    ],
  }))
}

export const doctorApi = {
  /** UC-12: patients under the logged-in doctor's care. */
  async listPatients(): Promise<DoctorPatient[]> {
    const [patients, watch] = await Promise.all([
      apiRequest<PatientSummaryDto[]>('/api/v1/patients'),
      watchDashboard(),
    ])
    return patients.map((p) =>
      toDoctorPatient(p, '', watch && watch.patient.patientId === p.patientId ? watch.openAlertCount : 0),
    )
  },

  /** UC-13: one patient's profile. */
  async getPatient(id: string): Promise<DoctorPatient> {
    const [p, watch] = await Promise.all([
      apiRequest<PatientProfileDto>(`/api/v1/patients/${encodeURIComponent(id)}`),
      watchDashboard(),
    ])
    const openAlerts = watch && watch.patient.patientId === p.patientId ? watch.openAlertCount : 0
    return toDoctorPatient(p, p.responsibleDoctorName ?? '', openAlerts)
  },

  /** UC-37: heart rate and SpO2 of the last 24 hours, one point every 30 s, plus the live reading. */
  async listVitals(patientId: string): Promise<VitalReading[]> {
    const watch = await watchDashboard()
    if (!watch || String(watch.patient.patientId) !== patientId) throw new ApiError(404, 'DEVICE_NOT_ASSIGNED')
    const [hr, sp] = await Promise.all([
      apiRequest<VitalHistoryDto>('/api/v1/watch/vitals/history?metric=hr'),
      apiRequest<VitalHistoryDto>('/api/v1/watch/vitals/history?metric=spo2'),
    ])
    const spByTime = new Map(sp.points.map((p) => [p.t, p.v]))
    const out: VitalReading[] = []
    for (const p of hr.points) {
      const spo2 = spByTime.get(p.t)
      if (spo2 !== undefined) out.push({ t: p.t, hr: p.v, spo2, source: 'WATCH' })
    }
    // Add the live reading (finger on the sensor) so the chart and table update at once.
    const last = out[out.length - 1]
    if (watch.online && watch.fingerOn && watch.updatedAt && watch.heartRate.value > 0 && watch.spo2.value > 0
        && (!last || watch.updatedAt - last.t > 5000)) {
      out.push({ t: watch.updatedAt, hr: watch.heartRate.value, spo2: watch.spo2.value, source: 'WATCH' })
    }
    return out
  },

  /** UC-39: alerts of the watch (empty when no watch patient is visible to this doctor). */
  async listAlerts(): Promise<DoctorAlert[]> {
    const watch = await watchDashboard()
    if (!watch) return []
    return alertsOf(watch, await apiRequest<LiveAlertDto[]>('/api/v1/watch/alerts'))
  },

  /** UC-40 */
  async acknowledgeAlert(id: number): Promise<DoctorAlert> {
    await apiRequest<void>(`/api/v1/watch/alerts/${id}/acknowledge`, { method: 'POST' })
    return findAlert(id)
  },

  /** UC-41: only the responsible doctor. */
  async resolveAlert(id: number, note: string): Promise<DoctorAlert> {
    await apiRequest<void>(`/api/v1/watch/alerts/${id}/resolve`, { method: 'POST', body: { note: note.trim() } })
    return findAlert(id)
  },

  /** UC-46: reports of the doctor's patients, newest first. */
  async listSymptomReports(): Promise<SymptomReportItem[]> {
    const list = await apiRequest<SymptomReportDto[]>('/api/v1/symptom-reports')
    return list.map(toReport)
  },

  /** UC-45: the reply goes only to the elderly user (BR-19). */
  async replySymptom(id: number, message: string): Promise<SymptomReportItem> {
    const report = await apiRequest<SymptomReportDto>(`/api/v1/symptom-reports/${id}/reply`, {
      method: 'POST',
      body: { message: message.trim() },
    })
    return toReport(report)
  },
}

async function findAlert(id: number): Promise<DoctorAlert> {
  const alert = (await doctorApi.listAlerts()).find((a) => a.id === id)
  if (!alert) throw new ApiError(404, 'ALERT_NOT_FOUND')
  return alert
}

function toReport(r: SymptomReportDto): SymptomReportItem {
  const { patientId, patientCode, patientName, ...rest } = r
  return {
    ...rest,
    note: r.note ?? '',
    patient: { id: String(patientId), name: patientName ?? '', code: patientCode ?? '' },
  }
}

import type { DoctorPatientSummary } from '../api/doctor/patients'
import { normalizeSearch } from '../app/header-search'

export interface PatientListFilters {
  query: string
  exam: 'all' | 'new' | 'done'
  alert: 'all' | 'critical' | 'warning' | 'any' | 'none'
  today: boolean
  male?: boolean
  female?: boolean
}

export function selectPatients(patients: DoctorPatientSummary[], filters: PatientListFilters): DoctorPatientSummary[] {
  const query = normalizeSearch(filters.query)
  const filterGender = Boolean(filters.male || filters.female)
  return patients.filter(patient => {
    if (query && !normalizeSearch(
      `${patient.fullName ?? ''} ${patient.patientCode} ${patient.phone ?? ''}`,
    ).includes(query)) return false
    if (filters.exam === 'new' && patient.lastCompletedAt) return false
    if (filters.exam === 'done' && !patient.lastCompletedAt) return false
    if (filters.today && !patient.hasBookedToday) return false
    if (filterGender) {
      const matched = (filters.male && patient.gender === 'Male')
        || (filters.female && patient.gender === 'Female')
      if (!matched) return false
    }
    if (filters.alert === 'critical' && !patient.hasCriticalAlert) return false
    if (filters.alert === 'warning' && !patient.hasWarningAlert) return false
    if (filters.alert === 'any' && !patient.hasCriticalAlert && !patient.hasWarningAlert) return false
    if (filters.alert === 'none' && (patient.hasCriticalAlert || patient.hasWarningAlert)) return false
    return true
  }).sort((a, b) => {
    const aPriority = a.hasCriticalAlert ? 0 : a.hasWarningAlert ? 1 : 2
    const bPriority = b.hasCriticalAlert ? 0 : b.hasWarningAlert ? 1 : 2
    return aPriority - bPriority || Number(b.hasBookedToday) - Number(a.hasBookedToday)
      || (a.fullName ?? a.patientCode).localeCompare(b.fullName ?? b.patientCode, 'vi')
      || a.patientCode.localeCompare(b.patientCode, 'vi') || a.patientId - b.patientId
  })
}

export function patientGender(gender: string | null): string {
  const labels: Record<string, string> = { Male: 'Nam', Female: 'Nữ', Other: 'Khác' }
  return gender ? labels[gender] ?? 'Chưa ghi nhận' : 'Chưa ghi nhận'
}

/** Database timestamps are clinic-local, not the browser's local timezone. */
export function formatClinicDate(value: string, withTime = false): string {
  const [date, time] = value.split('T')
  const [year, month, day] = date.split('-')
  return `${day}/${month}/${year}${withTime ? ` · ${time.slice(0, 5)}` : ''}`
}

function localTodayIso(): string {
  return new Intl.DateTimeFormat('sv-SE', { timeZone: 'Asia/Ho_Chi_Minh' }).format(new Date())
}

export function isClinicToday(value: string, hasBookedToday: boolean, todayIso = localTodayIso()): boolean {
  return hasBookedToday && value.slice(0, 10) === todayIso
}

export function formatNextAppointment(value: string, hasBookedToday: boolean, todayIso = localTodayIso()): string {
  if (isClinicToday(value, hasBookedToday, todayIso)) {
    const time = value.split('T')[1]?.slice(0, 5) ?? ''
    return time ? `Hôm nay · ${time}` : 'Hôm nay'
  }
  return formatClinicDate(value, true)
}

export function groupReviews(rows: DoctorPatientSummary[], today: string) {
  const pinned = rows.filter(p => p.review?.pinnedAt.slice(0, 10) === today)
  const todo = pinned.filter(p => !p.review?.completedAt)
  const done = pinned.filter(p => p.review?.completedAt)
  todo.sort((a, b) => a.review!.pinnedAt.localeCompare(b.review!.pinnedAt) || a.patientId - b.patientId)
  done.sort((a, b) => b.review!.completedAt!.localeCompare(a.review!.completedAt!) || a.patientId - b.patientId)
  return { todo, done }
}

export function groupPatients(rows: DoctorPatientSummary[]) {
  return {
    all: rows,
    alerts: rows.filter(p => p.hasOpenAlert),
    watching: rows.filter(p => p.hasAcknowledgedAlert),
    arrived: rows.filter(p => p.waitingScheduledAt).sort((a, b) =>
      a.waitingScheduledAt!.localeCompare(b.waitingScheduledAt!) || a.patientId - b.patientId),
    examined: rows.filter(p => p.lastCompletedAt && !p.waitingScheduledAt).sort((a, b) =>
      b.lastCompletedAt!.localeCompare(a.lastCompletedAt!) || a.patientId - b.patientId),
  }
}

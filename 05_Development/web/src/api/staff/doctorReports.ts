import { apiRequest } from '../client'

export interface DoctorReportRow {
  doctorId: number
  doctorName: string
  specialty: string
  room: string
  active: boolean
  /** Patients the doctor is responsible for now (not affected by the dates). */
  managedPatients: number
  completedVisits: number
  examinedPatients: number
  cancelledVisits: number
  noShowVisits: number
}

/** Doctor report (ST_BaoCaoBacSi). */
export interface DoctorReportResponse {
  fromDate: string
  toDate: string
  doctors: DoctorReportRow[]
  totals: {
    managedPatients: number
    completedVisits: number
    /** Each patient once, even when seen by several doctors. */
    examinedPatients: number
    cancelledVisits: number
    noShowVisits: number
  }
}

export interface DoctorPatientRow {
  patientId: number
  patientCode: string
  fullName: string
  phone: string
  gender: string
  dateOfBirth: string
  /** Active or Inactive. */
  status: string
  lastVisit: string | null
  nextVisit: string | null
}

/** Patients of one doctor (ST_BaoCaoBacSiChiTiet). */
export interface DoctorPatientsResponse {
  doctor: { doctorId: number; doctorName: string; specialty: string; room: string; active: boolean }
  managedPatients: number
  followedPatients: number
  inactivePatients: number
  upcomingPatients: number
  patients: DoctorPatientRow[]
}

export interface AssignableDoctor {
  doctorId: number
  doctorName: string
  specialty: string
  room: string
  managedPatients: number
}

export function fetchDoctorReport(doctorId: number | null, from: string, to: string): Promise<DoctorReportResponse> {
  const qs = new URLSearchParams({ from, to })
  if (doctorId !== null) qs.set('doctorId', String(doctorId))
  return apiRequest<DoctorReportResponse>(`/api/v1/staff/reports/doctors?${qs.toString()}`)
}

export function fetchDoctorPatients(doctorId: number, keyword: string): Promise<DoctorPatientsResponse> {
  const qs = keyword.trim() ? `?keyword=${encodeURIComponent(keyword.trim())}` : ''
  return apiRequest<DoctorPatientsResponse>(`/api/v1/staff/reports/doctors/${doctorId}/patients${qs}`)
}

export function fetchAssignableDoctors(): Promise<AssignableDoctor[]> {
  return apiRequest<AssignableDoctor[]>('/api/v1/staff/doctors/assignable')
}

/** Returns how many patients were moved. */
export function assignDoctor(patientIds: number[], newDoctorId: number): Promise<number> {
  return apiRequest<number>('/api/v1/staff/patients/doctor-assignment', {
    method: 'PUT',
    body: { patientIds, newDoctorId },
  })
}

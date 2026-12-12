import type {
  AppointmentRange,
  DoctorAppointmentDetail,
  DoctorAppointmentList,
  ExamInput,
  PrescribingContext,
  ListQuery,
  MedicalRecordSummary,
} from '../../types/appointment'
import { apiRequest } from '../client'

/** "My appointments" (DR_LichKham): today's counters and one page of the range, searched on the back end. */
export function fetchMyAppointments(range: AppointmentRange, query: ListQuery): Promise<DoctorAppointmentList> {
  const params = new URLSearchParams({ range, q: query.q, page: String(query.page), size: String(query.size) })
  return apiRequest<DoctorAppointmentList>(`/api/v1/doctor/appointments?${params}`)
}

export function fetchMyAppointment(appointmentId: number): Promise<DoctorAppointmentDetail> {
  return apiRequest<DoctorAppointmentDetail>(`/api/v1/doctor/appointments/${appointmentId}`)
}

/** "Call in" a checked-in patient: the visit moves from waiting to in exam. */
export function startExam(appointmentId: number) {
  return apiRequest<DoctorAppointmentDetail>(`/api/v1/doctor/appointments/${appointmentId}/start`, { method: 'POST' })
}

/** The called patient did not come in: back to the end of the waiting queue. */
export function patientNotPresent(appointmentId: number) {
  return apiRequest<DoctorAppointmentDetail>(`/api/v1/doctor/appointments/${appointmentId}/not-present`, {
    method: 'POST',
  })
}

/** UC-26: saves the exam note as a draft, or completes the visit when `complete` is true. */
export function saveExam(appointmentId: number, input: ExamInput) {
  return apiRequest<DoctorAppointmentDetail>(`/api/v1/doctor/appointments/${appointmentId}/exam`, {
    method: 'PUT',
    body: input,
  })
}

/** UC-14: the patient's medical record (allergies, chronic conditions, earlier visits). */
export function fetchMedicalRecord(patientId: number) {
  return apiRequest<MedicalRecordSummary>(`/api/v1/patients/${patientId}/medical-record`)
}

/** Allergies and current medicines of the patient, for prescribing in this visit. */
export function fetchPrescribingContext(appointmentId: number) {
  return apiRequest<PrescribingContext>(`/api/v1/doctor/appointments/${appointmentId}/prescribing-context`)
}

/** The doctor's care note (DR_GhiChu). `suggestedReexamDate` is yyyy-MM-dd or null. */
export function saveCareNote(appointmentId: number, frequencyNote: string, suggestedReexamDate: string | null) {
  return apiRequest<DoctorAppointmentDetail>(`/api/v1/doctor/appointments/${appointmentId}/care-note`, {
    method: 'PUT',
    body: { frequencyNote, suggestedReexamDate },
  })
}

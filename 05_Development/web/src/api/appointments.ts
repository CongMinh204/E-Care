import type {
  AppointmentRange,
  AppointmentRow,
  CaregiverTaskTypeOption,
  CheckInList,
  DoctorAppointmentDetail,
  DoctorAppointmentList,
} from '../types/appointment'
import { apiRequest } from './client'

/** "My appointments" (DR_LichKham): today's counters and the appointments of the range. */
export function fetchMyAppointments(range: AppointmentRange): Promise<DoctorAppointmentList> {
  return apiRequest<DoctorAppointmentList>(`/api/v1/doctor/appointments?range=${range}`)
}

export function fetchMyAppointment(appointmentId: number): Promise<DoctorAppointmentDetail> {
  return apiRequest<DoctorAppointmentDetail>(`/api/v1/doctor/appointments/${appointmentId}`)
}

/** UC-26 Record Appointment Result; the appointment becomes Completed. */
export function recordResult(appointmentId: number, findings: string, conclusion: string) {
  return apiRequest<DoctorAppointmentDetail>(`/api/v1/doctor/appointments/${appointmentId}/result`, {
    method: 'PUT',
    body: { findings, conclusion },
  })
}

/** The doctor's care note (DR_GhiChu). `suggestedReexamDate` is yyyy-MM-dd or null. */
export function saveCareNote(appointmentId: number, frequencyNote: string, suggestedReexamDate: string | null) {
  return apiRequest<DoctorAppointmentDetail>(`/api/v1/doctor/appointments/${appointmentId}/care-note`, {
    method: 'PUT',
    body: { frequencyNote, suggestedReexamDate },
  })
}

/** Active caregiver services of the catalog. */
export function fetchCaregiverTaskTypes(): Promise<CaregiverTaskTypeOption[]> {
  return apiRequest<CaregiverTaskTypeOption[]>('/api/v1/caregiver-task-types')
}

/** UC-65 (ST_CheckIn): today's appointments of every doctor. */
export function fetchTodayCheckIns(): Promise<CheckInList> {
  return apiRequest<CheckInList>('/api/v1/staff/check-ins')
}

/** UC-65: checks the patient in after the identity check; the doctor is notified. */
export function checkInAppointment(appointmentId: number): Promise<AppointmentRow> {
  return apiRequest<AppointmentRow>(`/api/v1/staff/check-ins/${appointmentId}`, { method: 'POST' })
}

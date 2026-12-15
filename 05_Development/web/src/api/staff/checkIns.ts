import type { AppointmentRow, CheckInList, ListQuery, VisitStage } from '../../types/appointment'
import { apiRequest } from '../client'

/** A doctor in the doctor filter of the check-in screen. */
export interface CheckInDoctor {
  doctorId: number
  fullName: string
}

/** UC-65 (ST_CheckIn): today's counters per step and one page of one step (tab), searched on the back end. */
export function fetchTodayCheckIns(doctorId: number | null, stage: VisitStage, query: ListQuery): Promise<CheckInList> {
  const params = new URLSearchParams({ stage, q: query.q, page: String(query.page), size: String(query.size) })
  if (doctorId !== null) params.set('doctorId', String(doctorId))
  return apiRequest<CheckInList>(`/api/v1/staff/check-ins?${params}`)
}

/** Doctors for the doctor filter (the bookable doctors; ids are Doctor ids like in the check-in rows). */
export function fetchCheckInDoctors(): Promise<CheckInDoctor[]> {
  return apiRequest<CheckInDoctor[]>('/api/v1/appointments/doctors')
}

/** Staff cancel a booked appointment the patient has not been checked in for; doctor and patient are notified. */
export function cancelAppointmentByStaff(appointmentId: number): Promise<AppointmentRow> {
  return apiRequest<AppointmentRow>(`/api/v1/staff/check-ins/${appointmentId}/cancel`, { method: 'POST' })
}

/** The patient did not come (30 minutes after the start); kept apart from a cancel. */
export function markNoShow(appointmentId: number): Promise<AppointmentRow> {
  return apiRequest<AppointmentRow>(`/api/v1/staff/check-ins/${appointmentId}/no-show`, { method: 'POST' })
}

/** UC-65: checks the patient in after the identity check; the doctor is notified. */
export function checkInAppointment(appointmentId: number): Promise<AppointmentRow> {
  return apiRequest<AppointmentRow>(`/api/v1/staff/check-ins/${appointmentId}`, { method: 'POST' })
}

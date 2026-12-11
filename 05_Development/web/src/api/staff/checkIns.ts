import type { AppointmentRow, CheckInList } from '../../types/appointment'
import { apiRequest } from '../client'

/** UC-65 (ST_CheckIn): today's appointments of every doctor. */
export function fetchTodayCheckIns(): Promise<CheckInList> {
  return apiRequest<CheckInList>('/api/v1/staff/check-ins')
}

/** UC-65: checks the patient in after the identity check; the doctor is notified. */
export function checkInAppointment(appointmentId: number): Promise<AppointmentRow> {
  return apiRequest<AppointmentRow>(`/api/v1/staff/check-ins/${appointmentId}`, { method: 'POST' })
}

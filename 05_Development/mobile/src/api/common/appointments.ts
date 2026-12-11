/** Medical appointments (UC-10, UC-25). Called by Elderly and Family Member. */
import type {
  Appointment,
  BookablePatient,
  BookingDoctor,
  CreateAppointmentInput,
  DaySlots,
} from '../../types/appointment'
import { apiRequest } from '../client'

/** Patients the logged-in user may book for (the elderly user themself, or linked patients of a family member). */
export function fetchBookablePatients(): Promise<BookablePatient[]> {
  return apiRequest<BookablePatient[]>('/api/v1/appointments/bookable-patients')
}

export function fetchBookingDoctors(): Promise<BookingDoctor[]> {
  return apiRequest<BookingDoctor[]>('/api/v1/appointments/doctors')
}

/** Slots of a doctor for `days` days from `from` (yyyy-MM-dd; today when omitted). */
export function fetchSlots(doctorId: number, days = 7, from?: string): Promise<DaySlots[]> {
  const query = new URLSearchParams({ days: String(days) })
  if (from) query.set('from', from)
  return apiRequest<DaySlots[]>(`/api/v1/appointments/doctors/${doctorId}/slots?${query.toString()}`)
}

/** UC-10: books a free slot; the system confirms it at once. */
export function bookAppointment(input: CreateAppointmentInput): Promise<Appointment> {
  return apiRequest<Appointment>('/api/v1/appointments', { method: 'POST', body: input })
}

/** The patient's appointments, newest first. */
export function fetchAppointments(patientId: number): Promise<Appointment[]> {
  return apiRequest<Appointment[]>(`/api/v1/appointments?patientId=${patientId}`)
}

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

/**
 * Doctors with their earliest free slot. With a specialty: only its doctors, earliest free first;
 * without: every doctor by name.
 */
export function fetchBookingDoctors(patientId: number, specialty?: string): Promise<BookingDoctor[]> {
  // With the patient, the earliest slot skips the days that patient already has an appointment.
  const query = new URLSearchParams({ patientId: String(patientId) })
  if (specialty) query.set('specialty', specialty)
  return apiRequest<BookingDoctor[]>(`/api/v1/appointments/doctors?${query.toString()}`)
}

/** Specialties that can be booked. */
export function fetchSpecialties(): Promise<string[]> {
  return apiRequest<string[]>('/api/v1/appointments/specialties')
}

/** Slots of a doctor for `days` days from `from` (yyyy-MM-dd; tomorrow when omitted, no same-day booking). */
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

/** Cancels a booked appointment before it starts; the slot becomes free again and the doctor is notified. */
export function cancelAppointment(appointmentId: number): Promise<Appointment> {
  return apiRequest<Appointment>(`/api/v1/appointments/${appointmentId}/cancel`, { method: 'POST' })
}

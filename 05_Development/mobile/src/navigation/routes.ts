import type { Appointment } from '../types/appointment'

// Route names and parameters shared by the role navigators.
// The appointment screens are used by both the elderly user and family members.

export type AppointmentRoutes = {
  Appointments: { patientId?: number } | undefined
  BookAppointment: { patientId?: number } | undefined
  /** One appointment opened from the list; patientName is shown at the top. */
  AppointmentDetail: { appointment: Appointment; patientName?: string }
}

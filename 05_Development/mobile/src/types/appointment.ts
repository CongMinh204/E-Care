// Types matching the back-end DTOs of /api/v1/appointments (UC-10 Book Medical Appointment).
// Date-times are the center's local time without a zone, e.g. "2026-12-14T09:30:00".

export interface BookablePatient {
  gender?: string | null
  patientId: number
  fullName: string
  /** yyyy-MM-dd */
  dateOfBirth: string
}

export interface BookingDoctor {
  doctorId: number
  fullName: string
  specialty: string
  room: string
}

export interface Slot {
  start: string
  end: string
  /** false when the slot is taken or already past */
  available: boolean
}

export interface DaySlots {
  /** yyyy-MM-dd */
  date: string
  slots: Slot[]
}

export type AppointmentStatus = 'Booked' | 'Completed' | 'Cancelled'

export interface Appointment {
  appointmentId: number
  patientId: number
  doctorId: number
  doctorName: string
  specialty: string
  room: string
  start: string
  end: string
  status: AppointmentStatus
  findings: string | null
  conclusion: string | null
  /** The doctor's care note after the visit (frequency, proposed services…); only a note, nothing is booked. */
  frequencyNote: string | null
  /** yyyy-MM-dd; only the month is meaningful. */
  suggestedReexamDate: string | null
}

export interface CreateAppointmentInput {
  patientId: number
  doctorId: number
  start: string
}

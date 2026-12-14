// Types matching the back-end DTOs of /api/v1/appointments (UC-10 Book Medical Appointment).
// Date-times are the center's local time without a zone, e.g. "2026-12-14T09:30:00".

export interface BookablePatient {
  gender?: string | null
  patientId: number
  fullName: string
  /** yyyy-MM-dd */
  dateOfBirth: string
  /** Booked appointments that have not started yet. */
  upcomingCount: number
  /** How many upcoming appointments a patient may have at once. */
  maxUpcoming: number
  /** Days (yyyy-MM-dd, from today) that already have an appointment: one appointment per day. */
  bookedDates: string[]
}

export interface BookingDoctor {
  doctorId: number
  fullName: string
  specialty: string
  room: string
  /** Start of the earliest free slot in the booking window; null when there is none. */
  nextFreeSlot: string | null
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

export type AppointmentStatus = 'Booked' | 'Completed' | 'Cancelled' | 'NoShow'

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
  /** Reason for the visit written when booking; optional. */
  reason: string | null
  findings: string | null
  /** Shown once the visit is completed (null for a draft). */
  diagnosis: string | null
  conclusion: string | null
  /** The doctor's advice for the patient. */
  advice: string | null
  /** The doctor's care note after the visit (frequency, proposed services…); only a note, nothing is booked. */
  frequencyNote: string | null
  /** yyyy-MM-dd; only the month is meaningful. */
  suggestedReexamDate: string | null
  /** Set when Staff check the patient in at the center. */
  checkInTime: string | null
  /** Queue number of the day with this doctor, given at check-in. */
  queueNumber: number | null
  /** Medicines prescribed in this visit; only for a completed visit. */
  medicines: PrescribedMedicine[]
}

/** One medicine of the visit's prescription. `scheduleTimes` is "08:00,20:00". */
export interface PrescribedMedicine {
  itemId: number
  medicineName: string
  dosage: string
  unit: string
  frequencyPerDay: number
  scheduleTimes: string
  durationDays: number
  instructions: string | null
}

export interface CreateAppointmentInput {
  patientId: number
  doctorId: number
  start: string
  reason?: string
}

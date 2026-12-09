// Medical appointments as the doctor and the center staff see them.

export type AppointmentStatus = 'Booked' | 'Completed' | 'Cancelled'
export type AppointmentRange = 'TODAY' | 'WEEK' | 'ALL'

/** One row of DR_LichKham and ST_CheckIn. Times are local "yyyy-MM-ddTHH:mm:ss". */
export interface AppointmentRow {
  appointmentId: number
  start: string
  end: string
  status: AppointmentStatus
  /** Set by UC-65 Check In Patient; "checked in" is not a status. */
  checkInTime: string | null
  patientId: number
  patientCode: string
  patientName: string
  patientPhone: string
  doctorId: number
  doctorName: string
}

export interface DoctorAppointmentList {
  today: string
  todayTotal: number
  todayCheckedIn: number
  todayCompleted: number
  items: AppointmentRow[]
}

export interface CheckInList {
  date: string
  total: number
  checkedIn: number
  waiting: number
  items: AppointmentRow[]
}

export interface DoctorAppointmentDetail {
  appointmentId: number
  start: string
  end: string
  status: AppointmentStatus
  checkInTime: string | null
  findings: string | null
  conclusion: string | null
  frequencyNote: string | null
  suggestedReexamDate: string | null
  patientId: number
  patientCode: string
  patientName: string
  gender: string
  dateOfBirth: string
  patientPhone: string
  doctorName: string
}

export interface CaregiverTaskTypeOption {
  id: number
  taskName: string
}

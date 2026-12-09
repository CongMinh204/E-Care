// Types matching the back-end DTOs of the working schedule API (dto/schedule).

export type ShiftType = 'Morning' | 'Afternoon'

export const SHIFT_TYPES: readonly ShiftType[] = ['Morning', 'Afternoon']

export interface Shift {
  scheduleId: number
  /** yyyy-MM-dd */
  workDate: string
  shiftType: ShiftType
  /** HH:mm:ss */
  startTime: string
  endTime: string
  /** Appointments (Booked or Completed) inside the shift; such a shift cannot be removed. */
  appointmentCount: number
}

export interface WeekSchedule {
  doctorUserId: number
  /** Monday, yyyy-MM-dd */
  weekStart: string
  /** Sunday, yyyy-MM-dd */
  weekEnd: string
  shifts: Shift[]
}

export interface DoctorOption {
  userId: number
  fullName: string
  specialty: string
}

export interface ShiftInput {
  workDate: string
  shiftType: ShiftType
}

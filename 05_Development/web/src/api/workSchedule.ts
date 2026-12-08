import type { DoctorOption, ShiftInput, WeekSchedule } from '../types/workSchedule'
import { apiRequest } from './client'

/** "My Working Schedule": the logged-in doctor's shifts in the week of `week` (any day, yyyy-MM-dd). */
export function fetchMyWeek(week: string): Promise<WeekSchedule> {
  return apiRequest<WeekSchedule>(`/api/v1/doctor/work-schedules?week=${week}`)
}

/** UC-23: active doctors for the Staff drop-down list. */
export function fetchDoctors(): Promise<DoctorOption[]> {
  return apiRequest<DoctorOption[]>('/api/v1/staff/doctors')
}

/** UC-23: one doctor's shifts in the week of `week`. */
export function fetchDoctorWeek(doctorUserId: number, week: string): Promise<WeekSchedule> {
  return apiRequest<WeekSchedule>(`/api/v1/staff/doctors/${doctorUserId}/work-schedules?week=${week}`)
}

/** UC-23: saves the whole week; shifts that are not listed become days off. */
export function saveDoctorWeek(doctorUserId: number, week: string, shifts: ShiftInput[]): Promise<WeekSchedule> {
  return apiRequest<WeekSchedule>(`/api/v1/staff/doctors/${doctorUserId}/work-schedules?week=${week}`, {
    method: 'PUT',
    body: { shifts },
  })
}

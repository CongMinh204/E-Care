import type { WeekSchedule } from '../../types/workSchedule'
import { apiRequest } from '../client'

/** "My Working Schedule": the logged-in doctor's shifts in the week of `week` (any day, yyyy-MM-dd). */
export function fetchMyWeek(week: string): Promise<WeekSchedule> {
  return apiRequest<WeekSchedule>(`/api/v1/doctor/work-schedules?week=${week}`)
}

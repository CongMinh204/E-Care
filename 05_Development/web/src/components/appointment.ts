// Helpers shared by the appointment screens (DR_LichKham, DR_KetQuaKham, DR_GhiChu, ST_CheckIn).
import type { MessageKey } from '../i18n/vi'
import type { AppointmentStatus } from '../types/appointment'

/** "09:30" from "2026-12-10T09:30:00". */
export function timeOf(dateTime: string): string {
  return dateTime.slice(11, 16)
}

/** "10/12/2026" from "2026-12-10" or "2026-12-10T09:30:00". */
export function dateOf(value: string): string {
  const [year, month, day] = value.slice(0, 10).split('-')
  return `${day}/${month}/${year}`
}

/** "Thứ Năm, 10/12/2026" (or "Thursday, 10/12/2026") from "2026-12-10". */
export function longDate(isoDate: string, language: 'vi' | 'en'): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const weekday = new Date(year, month - 1, day).toLocaleDateString(language === 'vi' ? 'vi-VN' : 'en-GB', {
    weekday: 'long',
  })
  return `${weekday.charAt(0).toUpperCase()}${weekday.slice(1)}, ${dateOf(isoDate)}`
}

/** Full years from a yyyy-MM-dd birth date to today. */
export function ageOf(dateOfBirth: string): number {
  const [year, month, day] = dateOfBirth.split('-').map(Number)
  const now = new Date()
  let age = now.getFullYear() - year
  if (now.getMonth() + 1 < month || (now.getMonth() + 1 === month && now.getDate() < day)) age -= 1
  return age
}

/** Initials of the last two words of a name: "Phạm Văn Đức" -> "VĐ". */
export function initials(fullName: string): string {
  return fullName
    .trim()
    .split(/\s+/)
    .slice(-2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

export type StatusBadge = 'Booked' | 'CheckedIn' | 'Completed' | 'Cancelled'

/** Badge shown for an appointment: a booked one that is checked in shows "Checked in". */
export function badgeOf(status: AppointmentStatus, checkInTime: string | null): StatusBadge {
  if (status === 'Booked' && checkInTime) return 'CheckedIn'
  return status
}

export function badgeKey(badge: StatusBadge): MessageKey {
  return `appt.status.${badge}`
}

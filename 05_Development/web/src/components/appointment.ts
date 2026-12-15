// Helpers shared by the appointment screens (DR_LichKham, DR_KetQuaKham, DR_GhiChu, ST_CheckIn).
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

/** "Thứ Năm, 10/12/2026" from "2026-12-10". */
export function longDate(isoDate: string): string {
  const [year, month, day] = isoDate.split('-').map(Number)
  const weekday = new Date(year, month - 1, day).toLocaleDateString('vi-VN', { weekday: 'long' })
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

export type StatusBadge = 'Booked' | 'CheckedIn' | 'InExam' | 'Completed' | 'Cancelled' | 'NoShow'

/** Badge shown for an appointment: a booked one shows "Checked in" (waiting) or "In exam". */
export function badgeOf(status: AppointmentStatus, checkInTime: string | null, examStartedAt?: string | null): StatusBadge {
  if (status === 'Booked' && examStartedAt) return 'InExam'
  if (status === 'Booked' && checkInTime) return 'CheckedIn'
  return status
}

/** Local "yyyy-MM-ddTHH:mm:ss" of a Date (the back end sends clinic local times without a zone). */
export function localIso(date: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(
    date.getMinutes(),
  )}:${pad(date.getSeconds())}`
}

/** Whole minutes from a local "yyyy-MM-ddTHH:mm:ss" time to `now` (negative when it is still ahead). */
export function minutesSince(dateTime: string, now: Date): number {
  return Math.floor((now.getTime() - new Date(dateTime).getTime()) / 60000)
}

const BADGE_LABELS: Record<StatusBadge, string> = {
  Booked: 'Đã đặt',
  CheckedIn: 'Đã check-in',
  InExam: 'Đang khám',
  Completed: 'Hoàn tất',
  Cancelled: 'Đã hủy',
  NoShow: 'Không đến',
}

/** Vietnamese label of an appointment badge. */
export function badgeLabel(badge: StatusBadge): string {
  return BADGE_LABELS[badge]
}

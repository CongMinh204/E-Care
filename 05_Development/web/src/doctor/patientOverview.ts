import type { AppointmentRow } from '../types/appointment'

const clinicFormatter = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23',
})

export function clinicDateTime(now: Date): string {
  const parts = clinicFormatter.formatToParts(now)
  const part = (type: string) => parts.find(value => value.type === type)?.value
  return `${part('year')}-${part('month')}-${part('day')}T${part('hour')}:${part('minute')}:${part('second')}`
}

export function selectNextPatientAppointment(
  items: AppointmentRow[], patientId: string, now: Date,
): AppointmentRow | null {
  const currentTime = clinicDateTime(now)
  return items.filter(row => String(row.patientId) === patientId
    && row.status === 'Booked' && row.start >= currentTime)
    .sort((a, b) => a.start.localeCompare(b.start) || a.appointmentId - b.appointmentId)[0] ?? null
}

export function patientAge(dateOfBirth: string | null | undefined, now: Date): number | null {
  if (!dateOfBirth || !/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth)) return null
  const birth = new Date(`${dateOfBirth}T00:00:00Z`)
  if (!Number.isFinite(birth.getTime()) || birth.toISOString().slice(0, 10) !== dateOfBirth) return null
  const today = clinicDateTime(now).slice(0, 10)
  if (dateOfBirth > today) return null
  return Number(today.slice(0, 4)) - Number(dateOfBirth.slice(0, 4))
    - (today.slice(5) < dateOfBirth.slice(5) ? 1 : 0)
}

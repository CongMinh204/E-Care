// Helpers for the back end's local date-times ("2026-12-14T09:30:00") and dates ("2026-12-14").
// They work on the text directly, so the phone's time zone never shifts an appointment.

/** "2026-12-14T09:30:00" → "2026-12-14" */
export function datePart(dateTime: string): string {
  return dateTime.slice(0, 10)
}

/** "2026-12-14T09:30:00" → "09:30" */
export function timePart(dateTime: string): string {
  return dateTime.slice(11, 16)
}

function parts(date: string): [number, number, number] {
  const [y, m, d] = date.split('-').map(Number)
  return [y, m, d]
}

/** Day of the month: "2026-12-14" → 14 */
export function dayOfMonth(date: string): number {
  return parts(date)[2]
}

/** Month number: "2026-12-14" → 12 */
export function monthOf(date: string): number {
  return parts(date)[1]
}

/** ISO day of the week, 1 = Monday … 7 = Sunday. */
export function isoWeekday(date: string): 1 | 2 | 3 | 4 | 5 | 6 | 7 {
  const [y, m, d] = parts(date)
  const day = new Date(Date.UTC(y, m - 1, d)).getUTCDay()
  return (day === 0 ? 7 : day) as 1 | 2 | 3 | 4 | 5 | 6 | 7
}

/** "2026-12-14" → "14/12" */
export function dayMonth(date: string): string {
  const [, m, d] = parts(date)
  return `${String(d).padStart(2, '0')}/${String(m).padStart(2, '0')}`
}

/** Age in whole years on today's date. */
export function ageFrom(dateOfBirth: string, today = new Date()): number {
  const [y, m, d] = parts(dateOfBirth)
  let age = today.getFullYear() - y
  if (today.getMonth() + 1 < m || (today.getMonth() + 1 === m && today.getDate() < d)) age -= 1
  return age
}

/**
 * Local time as "yyyy-MM-ddTHH:mm:ss", comparable as text with the back end's date-times;
 * `plusMinutes` moves it forward (for example the 2-hour cancellation notice).
 */
export function nowLocal(plusMinutes = 0): string {
  const d = new Date(Date.now() + plusMinutes * 60_000)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`
}

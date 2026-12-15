// Week helpers with local dates (no time zone shift): weeks start on Monday.

/** yyyy-MM-dd of a local date. */
export function toIsoDate(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${date.getFullYear()}-${month}-${day}`
}

/** Local date from yyyy-MM-dd. */
export function fromIsoDate(value: string): Date {
  const [year, month, day] = value.split('-').map(Number)
  return new Date(year, month - 1, day)
}

export function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** Monday of the week that contains `date`. */
export function mondayOf(date: Date): Date {
  const day = (date.getDay() + 6) % 7 // Monday = 0 ... Sunday = 6
  const monday = addDays(date, -day)
  monday.setHours(0, 0, 0, 0)
  return monday
}

/** The 7 days of the week, Monday first. */
export function weekDays(monday: Date): Date[] {
  return Array.from({ length: 7 }, (_, i) => addDays(monday, i))
}

/** "07/12 - 13/12/2026" */
export function weekRangeLabel(monday: Date): string {
  const sunday = addDays(monday, 6)
  const dm = (d: Date) => `${String(d.getDate()).padStart(2, '0')}/${String(d.getMonth() + 1).padStart(2, '0')}`
  return `${dm(monday)} - ${dm(sunday)}/${sunday.getFullYear()}`
}

/** Key of one cell of the schedule grid: "2026-12-07|Morning". */
export function cellKey(workDate: string, shiftType: string): string {
  return `${workDate}|${shiftType}`
}

/** Number of appointments per cell, from the shifts returned by the API. */
export function appointmentCounts(
  shifts: readonly { workDate: string; shiftType: string; appointmentCount: number }[],
): Map<string, number> {
  return new Map(shifts.map((s) => [cellKey(s.workDate, s.shiftType), s.appointmentCount]))
}

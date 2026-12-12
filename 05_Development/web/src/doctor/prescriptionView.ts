import type { Prescription } from '../types/clinical'

export type AdherencePeriod = '7d' | '30d' | 'all'

function addCalendarDays(date: string, days: number): string {
  const value = new Date(`${date}T00:00:00Z`)
  value.setUTCDate(value.getUTCDate() + days)
  return value.toISOString().slice(0, 10)
}

export function getAdherenceRange(period: AdherencePeriod, now: Date) {
  const parts = new Intl.DateTimeFormat('en', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
  }).formatToParts(now)
  const part = (type: string) => parts.find(value => value.type === type)?.value
  const today = `${part('year')}-${part('month')}-${part('day')}`
  const to = `${today}T23:59:59`
  if (period === 'all') return { to, allTime: true }
  return { from: `${addCalendarDays(today, period === '7d' ? -6 : -29)}T00:00:00`, to, allTime: false }
}

export function getPrescriptionItemEndDate(startDate: string, durationDays: number): string {
  return addCalendarDays(startDate, durationDays - 1)
}

export function getPrescriptionEndDate(startDate: string, durationDays: number[]): string {
  if (!startDate || durationDays.length === 0
    || durationDays.some(days => !Number.isInteger(days) || days < 1 || days > 90)) return ''
  return getPrescriptionItemEndDate(startDate, Math.max(...durationDays))
}

export function splitPrescriptions(prescriptions: Prescription[]) {
  const newestFirst = (a: Prescription, b: Prescription) =>
    b.startDate.localeCompare(a.startDate) || b.prescriptionId - a.prescriptionId
  return {
    active: prescriptions.filter(row => row.status === 'Active').sort(newestFirst),
    history: prescriptions.filter(row => row.status !== 'Active').sort(newestFirst),
  }
}

import { describe, expect, it } from 'vitest'
import type { MedicationDose, Prescription } from '../src/api/common/medication'
import { isOngoingPrescription, medicationDoseLabel, partitionMedicationSchedule, prescriptionEndDate } from '../src/elderly/medicationSchedule'

const today = '2026-12-15'
const yesterday = '2026-12-14'
function course(id: number, status: Prescription['status'] = 'Active'): Prescription {
  return { prescriptionId: id, status, startDate: '2026-12-14', endDate: '2026-12-20', items: [] }
}
function dose(id: number, prescriptionId: number | null, status: MedicationDose['status'], date = today): MedicationDose {
  return { doseId: id, prescriptionId, patientId: 18, scheduledAt: `${date}T09:00:00`, status }
}

describe('current medication schedule and retained history', () => {
  it('labels late Pending doses without marking them missed or removing them from confirmation', () => {
    const pending = dose(1, 15, 'Pending')
    expect(medicationDoseLabel(pending, today + 'T09:29:59')).toBe('Chờ uống')
    expect(medicationDoseLabel(pending, today + 'T09:30:00')).toBe('Quá giờ, chưa xác nhận')
    expect(medicationDoseLabel(pending, today + 'T23:59:59')).toBe('Quá giờ, chưa xác nhận')
    expect(pending.status).toBe('Pending')
    expect(partitionMedicationSchedule([pending], [course(15)], today, yesterday).today).toEqual([pending])
  })

  it('keeps Taken and Missed labels regardless of elapsed time', () => {
    expect(medicationDoseLabel(dose(1, 15, 'Taken'), today + 'T23:59:59')).toBe('Đã uống')
    expect(medicationDoseLabel(dose(2, 15, 'Missed'), today + 'T23:59:59')).toBe('Bỏ lỡ')
  })

  it('keeps stopped Taken/Missed records in history and removes them from the daily denominator', () => {
    const doses = [dose(1, 15, 'Taken'), dose(2, 15, 'Missed'), dose(3, 16, 'Pending')]
    const result = partitionMedicationSchedule(doses, [course(15, 'Cancelled'), course(16)], today, yesterday)
    expect(result.today.map(row => row.doseId)).toEqual([3])
    expect(result.history.map(row => [row.dose.doseId, row.courseLabel])).toEqual([[1, 'Đã dừng'], [2, 'Đã dừng']])
    expect(doses).toHaveLength(3)
  })

  it('counts Taken and Missed doses from an active course, not only its pending doses', () => {
    const doses = [dose(1, 15, 'Taken'), dose(2, 15, 'Missed'), dose(3, 15, 'Pending')]
    const result = partitionMedicationSchedule(doses, [course(15)], today, yesterday)
    expect(result.today).toEqual(doses)
    expect(result.history).toEqual([])
  })

  it('moves yesterday missed doses to history when their course is stopped', () => {
    const doses = [dose(1, 15, 'Missed', yesterday), dose(2, 16, 'Missed', yesterday)]
    const result = partitionMedicationSchedule(doses, [course(15, 'Cancelled'), course(16)], today, yesterday)
    expect(result.yesterdayMissed.map(row => row.doseId)).toEqual([2])
    expect(result.history.map(row => row.dose.doseId)).toEqual([1])
  })

  it('never offers confirmation for an unlinked dose or a leftover pending dose from a stopped course', () => {
    const result = partitionMedicationSchedule([dose(1, null, 'Pending'), dose(2, 15, 'Pending')],
      [course(15, 'Cancelled')], today, yesterday)
    expect(result.today).toEqual([])
    expect(result.history).toEqual([])
  })

  it('includes the final course day, then moves its completed doses into history on the following day', () => {
    const order = { ...course(15), endDate: today }
    expect(isOngoingPrescription(order, today)).toBe(true)
    expect(partitionMedicationSchedule([dose(1, 15, 'Taken')], [order], '2026-12-16', today).history)
      .toEqual([{ dose: dose(1, 15, 'Taken'), courseLabel: 'Đã kết thúc' }])
  })

  it('derives a missing end date from current items across a year boundary', () => {
    const item = { itemId: 1, current: true, medicineName: 'A', dosage: '1', unit: 'Viên', scheduleTimes: '09:00', durationDays: 2 }
    const order = { ...course(15), startDate: '2026-12-31', endDate: null, items: [item, { ...item, itemId: 2, current: false, durationDays: 30 }] }
    expect(prescriptionEndDate(order)).toBe('2027-01-01')
  })

  it('does not display a future course in today schedule even if inconsistent doses are returned', () => {
    const order = { ...course(15), startDate: '2026-12-16' }
    expect(partitionMedicationSchedule([dose(1, 15, 'Pending')], [order], today, yesterday).today).toEqual([])
  })
})

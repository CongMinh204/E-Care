import { describe, expect, it } from 'vitest'
import { currentPrescriptionItems, toItemRequest } from '../../src/doctor/prescriptionItems'
import type { MedicineOption, PrescriptionItem } from '../../src/types/clinical'

const row: PrescriptionItem = {
  itemId: 77, medicineId: 4, current: true, medicineName: 'Bisoprolol (Concor) 2.5mg',
  dosage: '1', unit: 'Viên', frequencyPerDay: 1, scheduleTimes: '07:30',
  durationDays: 7, instructions: 'Dữ liệu giả',
}
const replacement: MedicineOption = {
  medicineId: 5, innName: 'Bisoprolol', brandName: 'Concor', strength: '5mg',
  defaultUnit: 'Viên', viName: null, route: 'Uống', displayName: 'Bisoprolol (Concor) 5mg',
}

describe('current prescription items and legacy reconciliation', () => {
  it('excludes retired rows without deleting or mutating history', () => {
    const retired = { ...row, itemId: 70, current: false }
    const items = [retired, row]

    expect(currentPrescriptionItems(items)).toEqual([row])
    expect(items).toHaveLength(2)
    expect(retired.current).toBe(false)
  })

  it('keeps rows from an older response without a current flag visible', () => {
    expect(currentPrescriptionItems([{ ...row, current: undefined }])).toHaveLength(1)
  })

  it.each([null, undefined, 0, -1])('requires an explicit catalog selection for unresolved ID %s', (medicineId) => {
    expect(() => toItemRequest({ ...row, medicineId })).toThrow('chọn lại thuốc')
  })

  it('submits the ID and preserves medication instructions and schedule', () => {
    expect(toItemRequest(row)).toEqual({
      medicineId: 4, medicineName: 'Bisoprolol (Concor) 2.5mg',
      dosage: '1', unit: 'Viên', frequencyPerDay: 1, scheduleTimes: '07:30',
      durationDays: 7, instructions: 'Dữ liệu giả',
    })
  })

  it('can resolve multiple legacy rows without trusting their free-text names', () => {
    const legacy = [{ ...row, medicineId: null }, { ...row, itemId: 78, medicineId: null }]
    const requests = legacy.map((item) => toItemRequest(item, replacement))

    expect(requests.map((request) => request.medicineId)).toEqual([5, 5])
    expect(requests[0].medicineName).toBe('Bisoprolol (Concor) 5mg')
    expect(legacy[0].medicineName).toBe('Bisoprolol (Concor) 2.5mg')
  })

  it('preserves the original dose unit when reconciling a legacy catalog ID', () => {
    const legacy = { ...row, medicineId: null, dosage: '5', unit: 'mg' }

    expect(toItemRequest(legacy, replacement)).toMatchObject({
      medicineId: 5, dosage: '5', unit: 'mg',
    })
  })
})

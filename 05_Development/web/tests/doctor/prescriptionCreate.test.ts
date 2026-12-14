import { describe, expect, it } from 'vitest'
import { buildPrescriptionCreate, type PrescriptionItemDraft } from '../../src/doctor/prescriptionItems'

const header = { patientId: 1, diagnosis: 'Hypertension', startDate: '2026-12-14' }
const item: PrescriptionItemDraft = { key: 1, medicineId: 2, medicineName: 'Catalog medicine',
  dosage: '1', unit: 'Viên', durationDays: '7', scheduleTimes: '20:00, 08:00', instructions: 'Sau ăn' }

describe('standalone prescription payload', () => {
  it('derives inclusive end date and sorted intake times without copying old identity', () => {
    const body = buildPrescriptionCreate(header, [{ ...item, itemId: 99 }])
    expect(body).not.toHaveProperty('appointmentId')
    expect(body.endDate).toBe('2026-12-20')
    expect(body.items[0]).toMatchObject({ frequencyPerDay: 2, scheduleTimes: '08:00,20:00', medicineId: 2 })
    expect(body.items[0]).not.toHaveProperty('itemId')
  })
  it.each([{ medicineId: null }, { dosage: '' }, { unit: '1' }, { instructions: '' },
    { durationDays: '0' }, { durationDays: '91' }, { durationDays: '1.5' },
    { scheduleTimes: '08:00,08:00' }, { scheduleTimes: '24:00' },
    { scheduleTimes: Array.from({ length: 13 }, (_, n) => String(n).padStart(2, '0') + ':00').join(',') }])(
    'rejects invalid or unselected medicine %j', patch => {
      expect(() => buildPrescriptionCreate(header, [{ ...item, ...patch }])).toThrow()
    })
  it('rejects duplicate catalog identities', () => {
    expect(() => buildPrescriptionCreate(header, [item, { ...item, key: 2 }])).toThrow()
  })
})

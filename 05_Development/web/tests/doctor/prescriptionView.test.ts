import { describe, expect, it } from 'vitest'
import { getAdherenceRange, getPrescriptionItemEndDate, splitPrescriptions } from '../../src/doctor/prescriptionView'
import type { Prescription } from '../../src/types/clinical'

const prescription = (id: number, status: string, startDate: string): Prescription => ({
  prescriptionId: id, patientId: 1, doctorId: 4, doctorName: 'Test Doctor', appointmentId: 11,
  diagnosis: null, startDate, endDate: null, notes: null, status, items: [],
})

describe('prescription view dates and groups', () => {
  const midnightVietnam = new Date('2026-12-11T17:30:00Z')

  it('includes today and the preceding six clinic-local calendar days', () => {
    expect(getAdherenceRange('7d', midnightVietnam)).toEqual({
      from: '2026-12-06T00:00:00', to: '2026-12-12T23:59:59', allTime: false,
    })
  })

  it('uses exactly thirty inclusive clinic days across a month boundary', () => {
    expect(getAdherenceRange('30d', midnightVietnam)).toEqual({
      from: '2026-11-13T00:00:00', to: '2026-12-12T23:59:59', allTime: false,
    })
  })

  it('does not fabricate an earliest date for the all-time request', () => {
    expect(getAdherenceRange('all', midnightVietnam)).toEqual({
      to: '2026-12-12T23:59:59', allTime: true,
    })
  })

  it('counts an item final day inclusively, including a leap day', () => {
    expect(getPrescriptionItemEndDate('2028-02-28', 3)).toBe('2028-03-01')
    expect(getPrescriptionItemEndDate('2026-12-31', 1)).toBe('2026-12-31')
    expect(getPrescriptionItemEndDate('2026-12-12', 30)).toBe('2027-01-10')
  })

  it('keeps every Active prescription and sorts both groups without mutating input', () => {
    const input = [
      prescription(2, 'Active', '2026-12-01'), prescription(5, 'Cancelled', '2026-11-20'),
      prescription(1, 'Completed', '2026-11-01'), prescription(8, 'Active', '2026-12-01'),
    ]
    const result = splitPrescriptions(input)
    expect(result.active.map(row => row.prescriptionId)).toEqual([8, 2])
    expect(result.history.map(row => row.prescriptionId)).toEqual([5, 1])
    expect(input.map(row => row.prescriptionId)).toEqual([2, 5, 1, 8])
  })
})

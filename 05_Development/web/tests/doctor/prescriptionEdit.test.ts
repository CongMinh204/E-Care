import { describe, expect, it } from 'vitest'
import { buildPrescriptionUpdate, PrescriptionItemDraftError } from '../../src/doctor/prescriptionItems'
import { getPrescriptionEndDate } from '../../src/doctor/prescriptionView'
import type { PrescriptionItemDraft } from '../../src/doctor/prescriptionItems'
import type { MedicineOption } from '../../src/types/clinical'

const header = { diagnosis: ' Test ', startDate: '2026-12-12', endDate: null, notes: ' Note ' }
const catalog: MedicineOption[] = [{
  medicineId: 1, innName: 'Amlodipine', brandName: null, viName: null, strength: '5mg',
  defaultUnit: 'Viên', route: 'Uống', displayName: 'Amlodipine 5mg',
}]
const item = (): PrescriptionItemDraft => ({
  key: 1, medicineId: 1, medicineName: 'Historical snapshot', dosage: '1/2', unit: 'mg',
  scheduleTimes: '20:45,08:15', durationDays: '7', instructions: ' Uống sau ăn ',
})

describe('prescription edit payload', () => {
  it('preserves textual dosage and unit, normalizes actual times, and uses a catalog ID', () => {
    const draft = item()
    const body = buildPrescriptionUpdate(header, [draft], catalog)
    expect(body).toEqual({
      diagnosis: ' Test ', startDate: '2026-12-12', endDate: '2026-12-18', notes: 'Note',
      items: [{ medicineId: 1, medicineName: 'Amlodipine 5mg', dosage: '1/2', unit: 'mg',
        frequencyPerDay: 2, scheduleTimes: '08:15,20:45', durationDays: 7, instructions: 'Uống sau ăn' }],
    })
    expect(draft.scheduleTimes).toBe('20:45,08:15')
  })

  it('does not guess a legacy medicine ID from its name', () => {
    expect(() => buildPrescriptionUpdate(header, [{ ...item(), medicineId: null }], catalog)).toThrow()
  })

  it('requires an active catalog selection even when the snapshot still has an ID', () => {
    expect(() => buildPrescriptionUpdate(header, [item()], [])).toThrow()
  })

  it('blocks duplicate IDs without conflating different strengths/IDs', () => {
    expect(() => buildPrescriptionUpdate(header, [item(), { ...item(), key: 2 }], catalog)).toThrow()
    const second = { ...catalog[0], medicineId: 2, strength: '10mg', displayName: 'Amlodipine 10mg' }
    expect(buildPrescriptionUpdate(header, [item(), { ...item(), key: 2, medicineId: 2 }],
      [...catalog, second]).items).toHaveLength(2)
  })

  it.each(['08:15,08:15', '25:00', '08:15,', '', '8:15'])('rejects invalid or duplicate schedule %s', scheduleTimes => {
    expect(() => buildPrescriptionUpdate(header, [{ ...item(), scheduleTimes }], catalog)).toThrow()
  })

  it.each(['0', '91', '1.5', ''])('rejects invalid duration %s', durationDays => {
    expect(() => buildPrescriptionUpdate(header, [{ ...item(), durationDays }], catalog)).toThrow()
  })

  it('requires at least one item and a valid start date', () => {
    expect(() => buildPrescriptionUpdate(header, [], catalog)).toThrow()
    expect(() => buildPrescriptionUpdate({ ...header, startDate: '' }, [item()], catalog)).toThrow()
  })

  it('derives the end date instead of trusting a stale manually entered header', () => {
    expect(buildPrescriptionUpdate({ ...header, endDate: '2026-12-17' }, [item()], catalog).endDate)
      .toBe('2026-12-18')
    expect(buildPrescriptionUpdate({ ...header, endDate: '2099-12-18' }, [item()], catalog).endDate)
      .toBe('2026-12-18')
  })

  it('keeps the existing line ID and locked historical name rather than renaming it from the catalog', () => {
    const body = buildPrescriptionUpdate(header, [{ ...item(), itemId: 71 }], catalog)
    expect(body.items[0]).toMatchObject({ itemId: 71, medicineName: 'Historical snapshot', unit: 'mg' })
  })

  it('derives inclusive longest-item dates and updates after removal, including leap days', () => {
    expect(getPrescriptionEndDate('2026-12-12', [7, 30])).toBe('2027-01-10')
    expect(getPrescriptionEndDate('2026-12-12', [7])).toBe('2026-12-18')
    expect(getPrescriptionEndDate('2028-02-28', [2])).toBe('2028-02-29')
    expect(getPrescriptionEndDate('2026-12-12', [1])).toBe('2026-12-12')
  })

  it('does not render a made-up derived date while an editable input is incomplete', () => {
    expect(getPrescriptionEndDate('', [7])).toBe('')
    expect(getPrescriptionEndDate('2026-12-12', [])).toBe('')
    expect(getPrescriptionEndDate('2026-12-12', [7, 0])).toBe('')
    expect(getPrescriptionEndDate('2026-12-12', [NaN])).toBe('')
  })

  it('identifies the exact invalid draft so its collapsed editor can open', () => {
    try {
      buildPrescriptionUpdate(header, [{ ...item(), key: 42, scheduleTimes: '08:15,08:15' }], catalog)
      expect.fail('Duplicate schedule must be rejected')
    } catch (err) {
      expect(err).toBeInstanceOf(PrescriptionItemDraftError)
      expect((err as PrescriptionItemDraftError).itemKey).toBe(42)
      expect((err as PrescriptionItemDraftError).field).toBe('scheduleTimes')
      expect((err as PrescriptionItemDraftError).cause).toBeInstanceOf(Error)
    }
  })

  it.each([{ dosage: ' ' }, { unit: '123' }, { instructions: '123' }])('rejects invalid required text %j', fields => {
    expect(() => buildPrescriptionUpdate(header, [{ ...item(), ...fields }], catalog)).toThrow()
  })
})

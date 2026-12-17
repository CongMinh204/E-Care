import { describe, expect, it } from 'vitest'
import { type VitalField, vitalErrors, vitalNumber } from '../../src/doctor/examVitals'

function values(partial: Partial<Record<VitalField, string>>): Record<VitalField, string> {
  return { systolicBp: '', diastolicBp: '', heartRate: '', temperature: '', spo2: '', ...partial }
}
const none = new Set<VitalField>()

describe('exam vitals checks', () => {
  it('accepts normal readings and empty fields', () => {
    expect(vitalErrors(values({ systolicBp: '130', diastolicBp: '85', heartRate: '78', temperature: '36,8', spo2: '97' }), none)).toEqual({})
    expect(vitalErrors(values({}), none)).toEqual({})
  })

  it('reports text the browser could not read instead of saving it as empty', () => {
    expect(vitalErrors(values({}), new Set<VitalField>(['heartRate']))).toEqual({ heartRate: 'Mạch phải là số.' })
  })

  it('rejects out-of-range values with the allowed range', () => {
    const errors = vitalErrors(values({ systolicBp: '999', temperature: '50', spo2: '101' }), none)
    expect(errors.systolicBp).toBe('HA tâm thu phải từ 50 đến 260 mmHg.')
    expect(errors.temperature).toBe('Nhiệt độ phải từ 30 đến 45 °C.')
    expect(errors.spo2).toBe('SpO2 phải từ 50 đến 100 %.')
  })

  it('requires whole numbers for blood pressure and pulse', () => {
    expect(vitalErrors(values({ systolicBp: '120.5', heartRate: '80.2' }), none)).toEqual({
      systolicBp: 'HA tâm thu phải là số nguyên.',
      heartRate: 'Mạch phải là số nguyên.',
    })
  })

  it('requires systolic above diastolic', () => {
    expect(vitalErrors(values({ systolicBp: '80', diastolicBp: '120' }), none)).toEqual({
      diastolicBp: 'HA tâm trương phải nhỏ hơn HA tâm thu.',
    })
  })

  it('reads a comma as the decimal mark', () => {
    expect(vitalNumber('36,8')).toBe(36.8)
    expect(vitalNumber('  ')).toBeNull()
  })
})

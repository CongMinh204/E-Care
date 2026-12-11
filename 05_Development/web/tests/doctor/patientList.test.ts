import { describe, expect, it } from 'vitest'
import type { DoctorPatientSummary } from '../../src/api/doctor/patients'
import { formatClinicDate, formatNextAppointment, patientGender, selectPatients } from '../../src/doctor/patientList'

const patient = (patientId: number, values: Partial<DoctorPatientSummary> = {}): DoctorPatientSummary => ({
  patientId, patientCode: `TEST-${patientId}`, fullName: `Patient ${patientId}`, phone: null,
  gender: 'Other', age: 70, activeConditions: [], hasBookedToday: false,
  hasCriticalAlert: false, hasWarningAlert: false, ...values,
})
const defaults = { query: '', exam: 'all', alert: 'all', today: false } as const

describe('doctor patient selection', () => {
  const people = [
    patient(1, { fullName: 'Nguyễn Văn An', phone: '0900009001', lastCompletedAt: '2026-12-08T08:00:00' }),
    patient(2, { fullName: 'Đỗ Thị Mai', phone: '0900009002', hasBookedToday: true }),
    patient(3, { fullName: 'Trần Thị Bình', hasWarningAlert: true }),
  ]

  it.each([
    ['nguyen van', [1]], ['ĐỖ', [2]], ['do thi', [2]], ['test-3', [3]],
    ['9001', [1]], ['  MAI  ', [2]], ['not found', []],
  ])('finds name, code and phone for %s without Vietnamese accents', (query, expected) => {
    expect(selectPatients(people, { ...defaults, query }).map(p => p.patientId)).toEqual(expected)
  })

  it('keeps never-examined patients with no record and treats today as an independent filter', () => {
    expect(selectPatients(people, { ...defaults, exam: 'new' }).map(p => p.patientId)).toEqual([3, 2])
    expect(selectPatients(people, { ...defaults, exam: 'done' }).map(p => p.patientId)).toEqual([1])
    expect(selectPatients(people, { ...defaults, exam: 'new', today: true }).map(p => p.patientId)).toEqual([2])
  })

  it('orders highest severity then today then name/code, without mutating the input', () => {
    const input = [
      patient(1, { fullName: 'C', hasBookedToday: true }),
      patient(2, { fullName: 'B', hasCriticalAlert: true, hasWarningAlert: true }),
      patient(3, { fullName: 'Z', hasCriticalAlert: true, hasBookedToday: true }),
      patient(4, { fullName: 'A', hasWarningAlert: true }),
      patient(5, { fullName: 'Same', patientCode: 'B' }),
      patient(6, { fullName: 'Same', patientCode: 'A' }),
    ]
    expect(selectPatients(input, defaults).map(p => p.patientId)).toEqual([3, 2, 4, 1, 6, 5])
    expect(input.map(p => p.patientId)).toEqual([1, 2, 3, 4, 5, 6])
  })

  it.each([
    ['critical', [1]], ['warning', [1, 2]], ['any', [1, 2]], ['none', [3]],
  ] as const)('filters %s alerts by actual severity flags', (alert, expected) => {
    const input = [
      patient(1, { hasCriticalAlert: true, hasWarningAlert: true }),
      patient(2, { hasWarningAlert: true }), patient(3),
    ]
    expect(selectPatients(input, { ...defaults, alert }).map(p => p.patientId)).toEqual(expected)
  })

  it('combines all filters before pagination and supports empty lists', () => {
    expect(selectPatients(people, { query: 'mai', exam: 'new', alert: 'none', today: true })
      .map(p => p.patientId)).toEqual([2])
    expect(selectPatients([], defaults)).toEqual([])
    expect(selectPatients(people, { ...defaults, query: 'mai', alert: 'any' })).toEqual([])
  })

  it('filters by male and female checkboxes without excluding genders when both are unchecked', () => {
    const input = [
      patient(1, { fullName: 'A', gender: 'Male' }),
      patient(2, { fullName: 'B', gender: 'Female' }),
      patient(3, { fullName: 'C', gender: 'Other' }),
    ]
    expect(selectPatients(input, defaults).map(p => p.patientId)).toEqual([1, 2, 3])
    expect(selectPatients(input, { ...defaults, male: true }).map(p => p.patientId)).toEqual([1])
    expect(selectPatients(input, { ...defaults, female: true }).map(p => p.patientId)).toEqual([2])
    expect(selectPatients(input, { ...defaults, male: true, female: true }).map(p => p.patientId)).toEqual([1, 2])
  })
})

describe('patient display fields', () => {
  it.each([['Male', 'Nam'], ['Female', 'Nữ'], ['Other', 'Khác'], [null, 'Chưa ghi nhận']])(
    'never turns gender %s into an invented male value', (value, label) => {
      expect(patientGender(value)).toBe(label)
    },
  )
  it('formats original clinic timestamps without browser timezone conversion', () => {
    expect(formatClinicDate('2026-12-12T00:30:00')).toBe('12/12/2026')
    expect(formatClinicDate('2026-12-12T00:30:00', true)).toBe('12/12/2026 · 00:30')
  })
  it('highlights today appointments as Hôm nay and keeps future dates formatted', () => {
    expect(formatNextAppointment('2026-12-12T10:30:00', true, '2026-12-12')).toBe('Hôm nay · 10:30')
    expect(formatNextAppointment('2026-12-13T10:30:00', true, '2026-12-12')).toBe('13/12/2026 · 10:30')
    expect(formatNextAppointment('2026-12-12T10:30:00', false, '2026-12-12')).toBe('12/12/2026 · 10:30')
  })
})

import { describe, expect, it } from 'vitest'
import { patientAge, selectNextPatientAppointment } from '../../src/doctor/patientOverview'
import { patientGender } from '../../src/doctor/patientList'
import type { AppointmentRow } from '../../src/types/appointment'

const now = new Date('2026-12-11T17:30:00Z')
const appointment = (appointmentId: number, start: string, extra: Partial<AppointmentRow> = {}): AppointmentRow => ({
  appointmentId, start, end: start.slice(0, 11) + '01:30:00', status: 'Booked', checkInTime: null,
  patientId: 7, patientCode: 'TEST-P007', patientName: 'Test Patient', patientPhone: '',
  doctorId: 4, doctorName: 'Test Doctor', ...extra,
})

describe('patient overview upcoming appointments', () => {
  it('selects the earliest upcoming booking for this patient in clinic time', () => {
    const rows = [
      appointment(8, '2026-12-13T08:00:00'),
      appointment(3, '2026-12-12T00:35:00', { patientId: 8 }),
      appointment(2, '2026-12-12T00:10:00'),
      appointment(4, '2026-12-12T00:40:00', { status: 'Cancelled' }),
      appointment(5, '2026-12-12T00:40:00', { status: 'Completed' }),
      appointment(7, '2026-12-12T01:00:00'),
      appointment(6, '2026-12-12T00:40:00'),
    ]
    expect(selectNextPatientAppointment(rows, '7', now)?.appointmentId).toBe(6)
    expect(rows[0].appointmentId).toBe(8)
  })

  it('includes a booking exactly at now and breaks ties by appointment ID', () => {
    expect(selectNextPatientAppointment([
      appointment(9, '2026-12-12T00:30:00'), appointment(2, '2026-12-12T00:30:00'),
    ], '7', now)?.appointmentId).toBe(2)
  })

  it('returns no appointment when only past or other-patient bookings remain', () => {
    expect(selectNextPatientAppointment([], '7', now)).toBeNull()
    expect(selectNextPatientAppointment([
      appointment(1, '2026-12-12T00:20:00'),
      appointment(2, '2026-12-13T08:00:00', { patientId: 8 }),
    ], '7', now)).toBeNull()
  })
})

describe('patient overview identity', () => {
  it.each([
    ['1954-12-12', 72], ['1954-12-13', 71], ['1954-12-11', 72],
    [null, null], ['', null], ['invalid', null], ['2026-02-30', null], ['2027-01-01', null],
  ])('calculates age for %s using the clinic date', (birth, expected) => {
    expect(patientAge(birth, now)).toBe(expected)
  })

  it('keeps unknown and Other gender distinct from male', () => {
    expect(patientGender(null)).toBe('Chưa ghi nhận')
    expect(patientGender('Other')).toBe('Khác')
  })
})

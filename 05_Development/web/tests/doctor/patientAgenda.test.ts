import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import type { DoctorPatientSummary } from '../../src/api/doctor/patients'
import { PatientAgenda } from '../../src/doctor/PatientAgenda'
import { I18nContext } from '../../src/i18n/context'

it('omits the booked appointment row without removing medical details or reminders', () => {
  const patient: DoctorPatientSummary = {
    patientId: 1, patientCode: 'TEST-P001', fullName: 'Nguyễn Văn An',
    gender: 'Male', activeConditions: ['Tăng huyết áp'],
    nextBookedAt: '2026-12-15T07:00:00', hasBookedToday: false,
    hasCriticalAlert: false, hasWarningAlert: false,
    hasOpenAlert: false, hasAcknowledgedAlert: false,
  }
  const html = renderToStaticMarkup(createElement(
    I18nContext.Provider,
    { value: { language: 'vi', setLanguage: () => {}, t: key => key } },
    createElement(PatientAgenda, {
      patient, now: '2026-12-14T10:00:00', onReview: async () => {},
      onProfile: () => {}, onCall: () => {}, onAlerts: () => {},
    }),
  ))

  expect(html).not.toContain('Lịch đã đặt')
  expect(html).not.toContain('15/12/2026')
  expect(html).toContain('Bệnh nền')
  expect(html).toContain('Tăng huyết áp')
  expect(html).toContain('Nhắc lịch khám')
})

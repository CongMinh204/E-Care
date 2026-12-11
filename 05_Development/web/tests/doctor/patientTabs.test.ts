import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PatientTabs } from '../../src/doctor/DoctorUi'
import { PATIENT_TABS } from '../../src/doctor/doctorFormat'

describe('patient appointment history navigation', () => {
  it('places a dedicated history tab immediately after prescriptions', () => {
    const prescriptionIndex = PATIENT_TABS.findIndex((tab) => tab.key === 'rx')

    expect(PATIENT_TABS[prescriptionIndex + 1]).toEqual({
      key: 'history', label: 'Lịch sử khám',
    })
  })

  it('keeps examination results as a separate tab', () => {
    expect(PATIENT_TABS.filter((tab) => tab.label === 'Kết quả khám')).toHaveLength(1)
  })

  it('renders the history tab with the selected navigation style', () => {
    const html = renderToStaticMarkup(createElement(PatientTabs, { active: 'history' }))

    expect(html).toMatch(/class="dr-tab dr-tab--on">Lịch sử khám<\/button>/)
  })
})

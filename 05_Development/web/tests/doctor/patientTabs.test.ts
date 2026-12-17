import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PatientTabs } from '../../src/doctor/DoctorUi'
import { PATIENT_TABS } from '../../src/doctor/doctorFormat'

describe('patient detail tabs', () => {
  it('has no separate visit history tab; visits are listed under exam results', () => {
    expect(PATIENT_TABS.some((tab) => tab.label === 'Lịch sử khám')).toBe(false)
    expect(PATIENT_TABS.filter((tab) => tab.label === 'Kết quả khám')).toHaveLength(1)
  })

  it('places exam results immediately after prescriptions', () => {
    const prescriptionIndex = PATIENT_TABS.findIndex((tab) => tab.key === 'rx')

    expect(PATIENT_TABS[prescriptionIndex + 1]).toEqual({ key: 'exam', label: 'Kết quả khám' })
  })

  it('renders the exam results tab with the selected navigation style', () => {
    const html = renderToStaticMarkup(createElement(PatientTabs, { active: 'exam' }))

    expect(html).toMatch(/class="dr-tab dr-tab--on">Kết quả khám<\/button>/)
  })
})

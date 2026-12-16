import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { PatientTabs } from '../../src/doctor/DoctorUi'
import { PATIENT_TABS } from '../../src/doctor/doctorFormat'
import { PatientTabs as StaffPatientTabs } from '../../src/staff/StaffUi'

describe('patient detail tabs', () => {
  it('keeps the approved six-tab order', () => {
    expect(PATIENT_TABS).toEqual([
      { key: 'overview', label: 'Tổng quan' },
      { key: 'record', label: 'Hồ sơ y tế' },
      { key: 'conditions', label: 'Bệnh mạn tính' },
      { key: 'rx', label: 'Đơn thuốc' },
      { key: 'exam', label: 'Kết quả khám' },
      { key: 'vitals', label: 'Chỉ số sinh tồn' },
    ])
  })

  it('selects the chronic conditions tab', () => {
    const html = renderToStaticMarkup(createElement(PatientTabs, { active: 'conditions' }))
    expect(html).toMatch(/class="dr-tab dr-tab--on">Bệnh mạn tính<\/button>/)
  })

  it('preserves the separate Staff navigation', () => {
    const html = renderToStaticMarkup(createElement(StaffPatientTabs, { active: 'record' }))
    expect([...html.matchAll(/>([^<>]+)<\/button>/g)].map(match => match[1])).toEqual([
      'Tổng quan', 'Hồ sơ y tế', 'Kế hoạch và ngưỡng', 'Đơn thuốc', 'Kết quả khám', 'Chỉ số sinh tồn',
    ])
  })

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

import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { describe, expect, it } from 'vitest'
import { MedicalRecordForm } from '../../src/doctor/MedicalRecordForm'
import type { LatestCompletedVisit, MedicalRecord, PatientProfile } from '../../src/types/clinical'

const profile: PatientProfile = {
  patientId: 7, userId: 10, patientCode: 'TEST-P007', fullName: 'Nguyễn Văn An',
  phone: '0900000101', email: null, cccd: '012345678901', dateOfBirth: '1952-03-12',
  gender: 'Male', address: 'Số 15, đường Hoa, phường Bình An, thành phố Thủ Đức',
  emergencyContact: 'Nguyễn Thị Hà, Hà Nội. Điện thoại: 0900000102',
  healthBackground: 'Tiền sử tổng hợp chưa phân loại bản thân hoặc gia đình.',
  responsibleDoctorId: 2, responsibleDoctorName: 'Bác sĩ phụ trách khác', status: 'Active',
}

const record: MedicalRecord = {
  medicalRecordId: 3, patientId: 7, bloodType: 'O+', allergies: 'Penicillin',
  pastDiagnoses: 'Chẩn đoán cũ đã lưu.', heightCm: 165, weightKg: 62,
  updatedBy: 2, chronicConditions: [], appointments: [],
  primaryFamilyContact: { fullName: 'Trần Thị Mai', address: 'Đà Nẵng', phone: '0900000103' },
}

const visit: LatestCompletedVisit = {
  appointmentId: 9, doctorId: 4, doctorName: 'Trần Minh Quân', specialty: 'Tim mạch',
  scheduledStart: '2026-12-16T09:00:00', checkInTime: '2026-12-16T09:15:00',
  reason: 'Tái khám theo hẹn.', symptoms: 'Đau đầu nhẹ ba ngày.',
  findings: 'Ghi chú khám chung chưa phân loại cơ quan.', diagnosis: 'Tăng huyết áp',
  conclusion: 'Tiếp tục theo dõi.', advice: 'Nghỉ ngơi, đo huyết áp.',
  suggestedReexamDate: '2026-12-30',
}

const render = (props: Partial<Parameters<typeof MedicalRecordForm>[0]> = {}) =>
  renderToStaticMarkup(createElement(MedicalRecordForm, {
    profile: null, record: null, visit: null, age: null, ...props,
  }))

function field(html: string, name: string): string {
  const match = html.match(new RegExp(`<div[^>]*data-field="${name}"[^>]*>([\\s\\S]*?)</div>`))
  expect(match, `Missing field ${name}`).not.toBeNull()
  return match?.[1] ?? ''
}

function text(html: string): string {
  return html.replace(/<[^>]+>/g, '').replace(/&nbsp;|\u00a0|×/g, '').trim()
}

describe('full read-only outpatient form', () => {
  it('retains the entire source inventory even without a record, patient or visit', () => {
    const html = render()
    for (const label of [
      'TT Y tế:', 'Chăm Sóc Sức Khỏe Người Cao Tuổi', 'Bệnh viện', 'BỆNH ÁN NGOẠI TRÚ', 'KHOA', 'MS: 15/BV-01', 'Số ngoại trú', 'Số lưu trữ',
      'I. HÀNH CHÍNH', '1. Họ và tên (In hoa)', '2. Sinh ngày', 'Tuổi', '3. Giới',
      '4. Nghề nghiệp', '5. Dân tộc', '6. Ngoại kiều', '7. Địa chỉ', 'Số nhà',
      'Thôn, phố', 'Xã, phường', 'Huyện (Q, Tx)', 'Tỉnh, thành phố', 'Mã huyện', 'Mã tỉnh',
      '8. Nơi làm việc', '9. Đối tượng', '1. BHYT', '2. Thu phí', '3. Miễn', '4. Khác',
      '10. BHYT giá trị đến ngày', 'Số thẻ BHYT', '11. Họ tên, địa chỉ người nhà khi cần báo tin',
      'Điện thoại số', '12. Đến khám bệnh lúc', '13. Số điện thoại người bệnh', 'CCCD',
      '14. Chẩn đoán của nơi giới thiệu', 'II. LÝ DO VÀO VIỆN', 'III. HỎI BỆNH',
      '1. Quá trình bệnh lý', '2. Tiền sử bệnh', '+ Bản thân', '+ Gia đình', 'IV. KHÁM BỆNH',
      '1. Toàn thân', '2. Các bộ phận', 'Mạch', 'SpO₂', 'Nhiệt độ', 'Huyết áp', 'Nhịp thở', 'Cân nặng',
      '3. Tóm tắt kết quả cận lâm sàng', '4. Chẩn đoán ban đầu', '5. Đã xử lý (thuốc, chăm sóc)',
      '6. Chẩn đoán khi ra viện', '7. Điều trị ngoại trú từ ngày', 'đến ngày',
      'Giám đốc bệnh viện', 'Bác sỹ khám bệnh', 'Họ và tên', 'TỔNG KẾT BỆNH ÁN',
      '1. Quá trình bệnh lý và diễn biến lâm sàng',
      '2. Tóm tắt kết quả xét nghiệm cận lâm sàng có giá trị chẩn đoán', '3. Chẩn đoán ra viện',
      '- Bệnh chính', '- Bệnh kèm theo (nếu có)', '4. Phương pháp điều trị',
      '5. Tình trạng người bệnh ra viện', '6. Hướng điều trị và các chế độ tiếp theo',
      'Hồ sơ, phim, ảnh', 'Loại', 'Số tờ', 'X-quang', 'CT Scanner', 'Siêu âm', 'Xét nghiệm',
      'Toàn bộ hồ sơ', 'Người giao hồ sơ', 'Người nhận hồ sơ', 'Bác sỹ điều trị',
    ]) expect(html).toContain(label)
    expect(html).not.toMatch(/Chưa ghi nhận|Chưa có|—|<input|<textarea|<select|<button/)
    expect(html.match(/class="mrf-box"/g)?.length).toBeGreaterThan(45)
    expect(html.match(/class="mrf-write-line"/g)?.length).toBeGreaterThan(15)
    expect(html.match(/aria-checked="true"/g)).toHaveLength(1)
    expect(field(html, 'sex')).toContain('aria-checked="false"')
    expect(field(html, 'insurance')).not.toContain('aria-checked="true"')
    expect(field(html, 'department')).toContain('mrf-empty')
    expect(html.indexOf('IV. KHÁM BỆNH')).toBeLessThan(html.indexOf('THÔNG TIN BỔ SUNG'))
    expect(html.indexOf('THÔNG TIN BỔ SUNG')).toBeLessThan(html.indexOf('TỔNG KẾT BỆNH ÁN'))
  })

  it('retains four code boxes beside each summary diagnosis', () => {
    const html = render()
    expect(html).toContain('aria-label="Mã bệnh chính: để trống"')
    expect(html).toContain('aria-label="Mã bệnh kèm theo: để trống"')
  })

  it('keeps patient phone and continuous CCCD before the single referral line with only Tự đến checked', () => {
    const html = render({ profile, age: 74 })
    expect(html.indexOf('13. Số điện thoại người bệnh')).toBeLessThan(html.indexOf('14. Chẩn đoán'))
    expect(text(field(html, 'patient-phone'))).toBe('13. Số điện thoại người bệnh0900000101')
    expect(text(field(html, 'cccd'))).toBe('CCCD012345678901')
    const referral = field(html, 'referral')
    expect(text(referral)).toContain('14. Chẩn đoán của nơi giới thiệu:Không có1. Y tế2. Tự đến')
    expect(referral).not.toMatch(/<br|<p[ >]/)
    expect(referral).toContain('aria-label="1. Y tế" aria-checked="false"')
    expect(referral).toContain('aria-label="2. Tự đến" aria-checked="true"')
    expect(text(field(html, 'patient-name'))).toContain('NGUYỄN VĂN AN')
  })

  it('preserves free text and visit results without inventing narrower clinical or discharge answers', () => {
    const html = render({ profile, record, visit, age: 74 })
    for (const value of [profile.address, profile.healthBackground, visit.findings, record.allergies,
      record.pastDiagnoses, visit.reason, visit.symptoms, visit.diagnosis, visit.conclusion, visit.advice,
      visit.doctorName, '30/12/2026', '09 giờ 15 phút, ngày 16 tháng 12 năm 2026']) {
      expect(text(html)).toContain(value)
    }
    const personalHistory = html.slice(html.indexOf('data-field="personal-history"'), html.indexOf('data-field="family-history"'))
    expect(text(personalHistory)).toContain(`Dị ứng:${record.allergies}`)
    expect(text(personalHistory)).toContain(`Chẩn đoán trước đây:${record.pastDiagnoses}`)
    expect(personalHistory).not.toContain(profile.healthBackground)
    expect(html).not.toContain('mrf-saved-history')
    for (const name of ['house-number', 'street', 'ward', 'district', 'province',
      'family-history', 'general-exam', 'organ-exam', 'paraclinical', 'treatment-given',
      'discharge-diagnosis', 'summary-course', 'summary-results', 'main-diagnosis',
      'associated-diagnosis', 'treatment-method', 'discharge-state', 'future-regimen']) {
      expect(field(html, name)).not.toMatch(/Số 15|Thủ Đức|Tiền sử tổng hợp|Ghi chú khám chung|Tăng huyết áp|Tiếp tục|Tim mạch|Nghỉ ngơi/)
      expect(field(html, name)).toContain('mrf-empty')
    }
    expect(text(field(html, 'department'))).toBe('KHOATim mạch')
    expect(field(html, 'contact-name')).toContain('Trần Thị Mai, Đà Nẵng')
    expect(field(html, 'contact-phone')).toContain('0900000103')
    expect(field(html, 'contact-name')).not.toContain('Nguyễn Thị Hà')
    expect(field(html, 'contact-phone')).not.toContain(profile.phone)
  })

  it('uses selected visit vitals with SpO2 below pulse, partial blood pressure and no source notes', () => {
    const html = render({ record, visit: { ...visit, vitals: {
      heartRate: 78, systolicBp: 125, diastolicBp: null, temperature: 36.5,
      spo2: 97, measuredAt: '2026-12-16T09:25:00',
    } } })
    expect(text(field(html, 'pulse'))).toBe('Mạch78lần/phút')
    expect(text(field(html, 'spo2'))).toBe('SpO₂97%')
    expect(html.indexOf('data-field="pulse"')).toBeLessThan(html.indexOf('data-field="spo2"'))
    expect(html.indexOf('data-field="spo2"')).toBeLessThan(html.indexOf('data-field="temperature"'))
    expect(text(field(html, 'blood-pressure'))).toBe('Huyết áp125 / mmHg')
    expect(text(field(html, 'temperature'))).toBe('Nhiệt độ36,5°C')
    expect(text(field(html, 'respiratory-rate'))).toBe('Nhịp thởlần/phút')
    expect(text(field(html, 'weight'))).toBe('Cân nặng62kg')
    expect(text(html)).not.toMatch(/Cân nặng lấy từ hồ sơ đã lưu|Chỉ số tại lần khám:|SpO₂ tại lần khám|09:25/)
    const noVisit = render({ record: { ...record, latestCompletedVisit: visit } })
    expect(text(field(noVisit, 'pulse'))).toBe('Mạchlần/phút')
    expect(text(field(noVisit, 'spo2'))).toBe('SpO₂%')
    expect(text(field(noVisit, 'initial-diagnosis'))).toBe('4. Chẩn đoán ban đầu')
    expect(text(field(noVisit, 'arrival'))).not.toContain('09 giờ')
  })

  it('does not use legacy emergency text or mark an unknown sex', () => {
    const html = render({ profile: { ...profile, emergencyContact: 'Người thân 0900000102', gender: 'Other' } })
    expect(text(field(html, 'contact-name'))).toBe('11. Họ tên, địa chỉ người nhà khi cần báo tin')
    expect(text(field(html, 'contact-phone'))).toBe('Điện thoại số')
    expect(field(html, 'sex')).not.toContain('aria-checked="true"')
  })

  it('shows the primary contact even without an administrative profile', () => {
    const html = render({ record })
    expect(text(field(html, 'contact-name'))).toContain('Trần Thị Mai, Đà Nẵng')
    expect(text(field(html, 'contact-phone'))).toBe('Điện thoại số0900000103')
  })

  it.each([
    [null, '', ''],
    [{ fullName: 'Trần Thị Mai' }, 'Trần Thị Mai', ''],
    [{ address: 'Đà Nẵng' }, 'Đà Nẵng', ''],
    [{ phone: '0900000103' }, '', '0900000103'],
    [{ fullName: ' ', address: '\t', phone: ' ' }, '', ''],
  ])('keeps missing contact parts blank without borrowing legacy values: %j', (contact, name, phone) => {
    const html = render({ profile, record: { ...record, primaryFamilyContact: contact } })
    expect(text(field(html, 'contact-name'))).toBe(`11. Họ tên, địa chỉ người nhà khi cần báo tin${name}`)
    expect(text(field(html, 'contact-phone'))).toBe(`Điện thoại số${phone}`)
    expect(field(html, 'contact-name')).not.toContain('Chưa ghi nhận')
  })

  it('escapes long contact details as text', () => {
    const html = render({ record: { ...record, primaryFamilyContact: {
      fullName: 'Hà <script>', address: 'Địa chỉ & ghi chú. '.repeat(40), phone: '0900000103',
    } } })
    expect(field(html, 'contact-name')).toContain('Hà &lt;script&gt;, Địa chỉ &amp; ghi chú.')
    expect(field(html, 'contact-name')).not.toContain('<script>')
  })

  it('leaves actual arrival blank when only the scheduled time exists and formats stored offsets in clinic time', () => {
    const withoutArrival = render({ visit: { ...visit, checkInTime: null } })
    expect(field(withoutArrival, 'arrival')).not.toContain('09 giờ')
    const withOffset = render({ visit: { ...visit, checkInTime: '2026-12-15T18:15:00Z' } })
    expect(text(field(withOffset, 'arrival'))).toContain('01 giờ 15 phút, ngày 16 tháng 12 năm 2026')
  })

  it('retains prescribed current medicines as supplemental data without filling treatment or episode dates', () => {
    const html = render({ visit, prescriptions: [{
      prescriptionId: 4, patientId: 7, doctorId: 4, doctorName: 'Trần Minh Quân', appointmentId: 9,
      diagnosis: 'Tăng huyết áp', startDate: '2026-12-16', endDate: '2026-12-22', notes: 'Lưu ý đã kê.', status: 'Active',
      items: [
        { itemId: 10, medicineId: 1, current: true, medicineName: 'Amlodipine (Amlor) 5mg', dosage: '1',
          unit: 'Viên', frequencyPerDay: 1, scheduleTimes: '08:00', durationDays: 7, instructions: 'Sau ăn' },
        { itemId: 11, medicineId: 2, current: false, medicineName: 'Retired medicine', dosage: '1',
          unit: 'Viên', frequencyPerDay: 1, scheduleTimes: '09:00', durationDays: 7, instructions: null },
      ],
    }] })
    expect(text(html)).toContain('Thuốc đã kê trong lần khám')
    expect(text(html)).toContain('Amlodipine (Amlor) 5mg')
    expect(text(html)).toContain('08:00')
    expect(text(html)).toContain('Sau ăn')
    expect(text(html)).toContain('22/12/2026')
    expect(html).not.toContain('Retired medicine')
    expect(field(html, 'treatment-given')).toContain('mrf-empty')
    expect(field(html, 'treatment-given')).not.toContain('Amlodipine')
    expect(field(html, 'episode-dates')).not.toContain('16/12/2026')
    expect(field(html, 'future-regimen')).not.toContain('Amlodipine')
  })

  it('includes every chronic condition with Vietnamese legacy severity and preserves long content', () => {
    const longText = 'Nội dung tiếng Việt dài cần giữ nguyên. '.repeat(80)
    const html = render({ record: { ...record, chronicConditions: Array.from({ length: 7 }, (_, index) => ({
      conditionId: index + 1, medicalRecordId: 3, conditionName: `Bệnh thử ${index + 1}`,
      diagnosedDate: index === 0 ? null : '2020-01-02', severity: index === 0 ? null : 'Moderate',
      notes: index === 6 ? longText : null, status: index === 6 ? 'Resolved' : 'Active', createdBy: 2,
    })) } })
    expect(html).toContain('Bệnh thử 7')
    expect(html).toContain('Mức độ: Vừa')
    expect(html).not.toContain('Moderate')
    expect(html).toContain('Đã ổn định')
    expect(text(html)).toContain(longText.trim())
    expect(html).toContain('Bác sỹ điều trị')
  })
})

import type { LatestCompletedVisit, MedicalRecord, PatientProfile, Prescription } from '../types/clinical'
import { conditionSeverityLabel } from './conditionSeverity'
import { getPrescriptionItemEndDate } from './prescriptionView'
import '../css/medicalRecordForm.css'

type SavedValue = string | number | null | undefined

function Answer({ value }: { value?: SavedValue }) {
  const empty = value == null || (typeof value === 'string' && !value.trim())
  return <span className={`mrf-answer${empty ? ' mrf-empty' : ''}`}>{empty ? '\u00a0' : value}</span>
}

function Field({ name, label, value }: { name?: string; label: string; value?: SavedValue }) {
  return <div className="mrf-field" data-field={name}>
    <span className="mrf-label">{label}</span><Answer value={value} />
  </div>
}

function Boxes({ count, value = '', label }: { count: number; value?: string; label: string }) {
  return <span className="mrf-boxes" role="img" aria-label={`${label}: ${value || 'để trống'}`}>
    {Array.from({ length: Math.max(count, value.length) }, (_, index) =>
      <span className="mrf-box" key={index} aria-hidden="true">{value[index] || '\u00a0'}</span>)}
  </span>
}

function Choice({ label, checked = false }: { label: string; checked?: boolean }) {
  return <span className="mrf-choice" role="checkbox" aria-label={label} aria-checked={checked}>
    <span className="mrf-tick" aria-hidden="true">{checked ? '×' : '\u00a0'}</span>{label}
  </span>
}

function Note({ name, label, value }: { name?: string; label?: string; value?: SavedValue }) {
  return <div className="mrf-note" data-field={name}>
    {label && <b>{label}</b>}
    <Answer value={value} />
    {!value && <div className="mrf-write-line" aria-hidden="true" />}
  </div>
}

function dateLabel(value: string | null | undefined): string {
  if (!value) return ''
  const date = value.slice(0, 10).split('-')
  return date.length === 3 ? `${date[2]}/${date[1]}/${date[0]}` : ''
}

function clinicTime(value: string | null | undefined): { date: string; hour: string; minute: string } | null {
  if (!value) return null
  const parsed = new Date(/(?:Z|[+-]\d\d:\d\d)$/.test(value) ? value : `${value}+07:00`)
  if (Number.isNaN(parsed.getTime())) return null
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: 'Asia/Ho_Chi_Minh', year: 'numeric', month: '2-digit', day: '2-digit',
    hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
  }).formatToParts(parsed)
  const part = (name: string) => parts.find(item => item.type === name)?.value ?? ''
  return { date: `${part('year')}-${part('month')}-${part('day')}`, hour: part('hour'), minute: part('minute') }
}

function numberLabel(value: number | null | undefined): string {
  return value == null ? '' : value.toLocaleString('vi-VN')
}

export function MedicalRecordForm({ profile, record, visit, age, prescriptions = [], onEditHistory, historyEditDisabled = false }: {
  profile: PatientProfile | null
  record: MedicalRecord | null
  visit: LatestCompletedVisit | null
  age: number | null
  prescriptions?: Prescription[]
  onEditHistory?: () => void
  historyEditDisabled?: boolean
}): React.JSX.Element {
  const birth = profile?.dateOfBirth?.slice(0, 10).split('-') ?? []
  const contact = record?.primaryFamilyContact
  const contactName = [contact?.fullName, contact?.address].filter(value => value?.trim()).join(', ')
  const contactPhone = contact?.phone?.trim() ? contact.phone : null
  const arrival = clinicTime(visit?.checkInTime)
  const arrivalDate = arrival?.date.split('-')
  const arrivalLabel = arrival && arrivalDate
    ? `${arrival.hour} giờ ${arrival.minute} phút, ngày ${arrivalDate[2]} tháng ${arrivalDate[1]} năm ${arrivalDate[0]}`
    : ''
  const vitals = visit?.vitals
  const conditions = record?.chronicConditions ?? []

  return <article className="dr-card dr-record mrf-form" aria-label="Bệnh án ngoại trú đầy đủ">
    <header className="mrf-header">
      <div className="mrf-original-header">
        <div><Field label="TT Y tế:" value="Chăm Sóc Sức Khỏe Người Cao Tuổi" /><Field label="Bệnh viện" /></div>
        <div className="mrf-title">
          <h1>BỆNH ÁN NGOẠI TRÚ</h1>
          <Field name="department" label="KHOA" value={visit?.specialty} />
        </div>
        <div>
          <div className="mrf-template-code">MS: 15/BV-01</div>
          <Field label="Số ngoại trú" /><Field label="Số lưu trữ" />
        </div>
      </div>
    </header>

    <section aria-labelledby="mrf-admin-heading">
      <div className="mrf-section-title"><h2 id="mrf-admin-heading">I. HÀNH CHÍNH</h2></div>
      <div className="mrf-body mrf-administrative">
        <Field name="patient-name" label="1. Họ và tên (In hoa)" value={profile?.fullName?.toLocaleUpperCase('vi-VN')} />
        <div className="mrf-field" data-field="birth-date">
          <span className="mrf-label">2. Sinh ngày</span>
          <div className="mrf-date-boxes">
            <Boxes count={2} value={birth[2]} label="Ngày sinh" /><span>/</span>
            <Boxes count={2} value={birth[1]} label="Tháng sinh" /><span>/</span>
            <Boxes count={4} value={birth[0]} label="Năm sinh" />
            <span>Tuổi</span><Boxes count={2} value={age == null ? '' : String(age)} label="Tuổi" />
          </div>
        </div>
        <div className="mrf-field" data-field="sex">
          <span className="mrf-label">3. Giới</span>
          <span className="mrf-choices">
            <Choice label="1. Nam" checked={profile?.gender === 'Male'} />
            <Choice label="2. Nữ" checked={profile?.gender === 'Female'} />
          </span>
        </div>
        <div className="mrf-field">
          <span className="mrf-label">4. Nghề nghiệp</span>
          <span className="mrf-inline"><Answer /><Boxes count={2} label="Mã nghề nghiệp" /></span>
        </div>
        <div className="mrf-field">
          <span className="mrf-label">5. Dân tộc</span>
          <span className="mrf-inline"><Answer /><Boxes count={2} label="Mã dân tộc" /></span>
        </div>
        <div className="mrf-field">
          <span className="mrf-label">6. Ngoại kiều</span>
          <span className="mrf-inline"><Answer /><Boxes count={2} label="Mã ngoại kiều" /></span>
        </div>
        <div className="mrf-field mrf-full">
          <span className="mrf-label">7. Địa chỉ</span>
          <div className="mrf-address-line">
            <Field name="house-number" label="Số nhà" /><Field name="street" label="Thôn, phố" />
            <Field name="ward" label="Xã, phường" />
          </div>
          <div className="mrf-address-line mrf-address-two">
            <Field name="district" label="Huyện (Q, Tx)" /><Field name="province" label="Tỉnh, thành phố" />
          </div>
          <div className="mrf-inline mrf-admin-codes">
            <span>Mã huyện</span><Boxes count={2} label="Mã huyện" />
            <span>Mã tỉnh</span><Boxes count={2} label="Mã tỉnh" />
          </div>
          {profile?.address?.trim() && <div className="mrf-saved-address">
            <Field label="Địa chỉ đã ghi nhận" value={profile.address} />
          </div>}
        </div>
        <Field label="8. Nơi làm việc" />
        <div className="mrf-field" data-field="insurance">
          <span className="mrf-label">9. Đối tượng</span>
          <span className="mrf-choices">
            <Choice label="1. BHYT" /><Choice label="2. Thu phí" /><Choice label="3. Miễn" /><Choice label="4. Khác" />
          </span>
        </div>
        <div className="mrf-field mrf-full">
          <span className="mrf-label">10. BHYT giá trị đến ngày</span>
          <div className="mrf-inline mrf-insurance-date">
            <span>Ngày</span><Boxes count={2} label="Ngày hết hạn BHYT" />
            <span>tháng</span><Boxes count={2} label="Tháng hết hạn BHYT" />
            <span>năm</span><Boxes count={4} label="Năm hết hạn BHYT" />
          </div>
          <div className="mrf-inline mrf-insurance-number">
            <span>Số thẻ BHYT</span><Boxes count={15} label="Số thẻ BHYT" />
          </div>
        </div>
        <Field name="contact-name" label="11. Họ tên, địa chỉ người nhà khi cần báo tin" value={contactName} />
        <Field name="contact-phone" label="Điện thoại số" value={contactPhone} />
        <div className="mrf-field mrf-full" data-field="arrival">
          <span className="mrf-label">12. Đến khám bệnh lúc</span>
          {arrivalLabel ? <Answer value={arrivalLabel} /> : <span className="mrf-blank-arrival">
            ......... giờ ....... phút, ngày ........ tháng ........ năm ........
          </span>}
        </div>
        <div className="mrf-patient-identifiers mrf-full">
          <Field name="patient-phone" label="13. Số điện thoại người bệnh" value={profile?.phone} />
          <Field name="cccd" label="CCCD" value={profile?.cccd?.replace(/\D/g, '')} />
        </div>
        <div className="mrf-field mrf-full mrf-referral" data-field="referral">
          <span className="mrf-label">14. Chẩn đoán của nơi giới thiệu:</span>
          <Answer value="Không có" />
          <span className="mrf-choices"><Choice label="1. Y tế" /><Choice label="2. Tự đến" checked /></span>
        </div>
      </div>
    </section>

    <section aria-labelledby="mrf-reason-heading">
      <div className="mrf-section-title"><h2 id="mrf-reason-heading">II. LÝ DO VÀO VIỆN</h2></div>
      <div className="mrf-body"><Note name="reason" value={visit?.reason} /></div>
    </section>

    <section aria-labelledby="mrf-history-heading">
      <div className="mrf-section-title"><h2 id="mrf-history-heading">III. HỎI BỆNH</h2></div>
      <div className="mrf-body">
        <Note name="disease-history" label="1. Quá trình bệnh lý" value={visit?.symptoms} />
        <div className="mrf-history-group">
          <div className="mrf-history-heading">
            <b>2. Tiền sử bệnh</b>
            {onEditHistory && <button type="button" className="mrf-history-edit" onClick={onEditHistory}
              disabled={historyEditDisabled} aria-label="Cập nhật tiền sử và dị ứng" title="Cập nhật tiền sử và dị ứng" aria-haspopup="dialog">
              <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8"
                strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
                <path d="m16 3 5 5M4 15 15.5 3.5a2.1 2.1 0 0 1 3 0l2 2a2.1 2.1 0 0 1 0 3L9 20l-6 1z" />
              </svg>
            </button>}
          </div>
          <div className="mrf-note" data-field="personal-history">
            <b>+ Bản thân</b>
            <div className="mrf-personal-entry">
              <span className="mrf-personal-label">Dị ứng:</span><Answer value={record?.allergies} />
            </div>
            <div className="mrf-personal-entry">
              <span className="mrf-personal-label">Chẩn đoán trước đây:</span><Answer value={record?.pastDiagnoses} />
            </div>
          </div>
          <Note name="family-history" label="+ Gia đình" />
          {profile?.healthBackground?.trim() &&
            <Note label="Tiền sử bệnh đã ghi nhận" value={profile.healthBackground} />}
        </div>
      </div>
    </section>

    <section aria-labelledby="mrf-exam-heading">
      <div className="mrf-section-title"><h2 id="mrf-exam-heading">IV. KHÁM BỆNH</h2></div>
      <div className="mrf-body">
        <div className="mrf-exam-top">
          <div><Note name="general-exam" label="1. Toàn thân" /><Note name="organ-exam" label="2. Các bộ phận" /></div>
          <div className="mrf-exam-vitals" aria-label="Chỉ số tại lần khám">
            <div data-field="pulse"><span>Mạch</span><b>{numberLabel(vitals?.heartRate)}</b><span>lần/phút</span></div>
            <div data-field="spo2"><span>SpO₂</span><b>{numberLabel(vitals?.spo2)}</b><span>%</span></div>
            <div data-field="temperature"><span>Nhiệt độ</span><b>{numberLabel(vitals?.temperature)}</b><span>°C</span></div>
            <div data-field="blood-pressure"><span>Huyết áp</span><b>{numberLabel(vitals?.systolicBp)} / {numberLabel(vitals?.diastolicBp)}</b><span>mmHg</span></div>
            <div data-field="respiratory-rate"><span>Nhịp thở</span><b /><span>lần/phút</span></div>
            <div data-field="weight"><span>Cân nặng</span><b>{numberLabel(record?.weightKg)}</b><span>kg</span></div>
          </div>
        </div>
        {visit?.findings?.trim() && <Note label="Khám lâm sàng đã ghi nhận" value={visit.findings} />}
        <Note name="paraclinical" label="3. Tóm tắt kết quả cận lâm sàng" />
        <Note name="initial-diagnosis" label="4. Chẩn đoán ban đầu" value={visit?.diagnosis} />
        <Note name="treatment-given" label="5. Đã xử lý (thuốc, chăm sóc)" />
        <div className="mrf-diagnosis-line">
          <Note name="discharge-diagnosis" label="6. Chẩn đoán khi ra viện" />
          <span>Mã</span><Boxes count={4} label="Mã chẩn đoán khi ra viện" />
        </div>
        <div className="mrf-treatment-dates" data-field="episode-dates">
          <b>7. Điều trị ngoại trú từ ngày</b><span>........./........./.............</span>
          <span>đến ngày</span><span>........./........./.............</span>
        </div>
        <div className="mrf-signature-date">Ngày ........ tháng ........ năm ........</div>
        <div className="mrf-signatures">
          <div><b>Giám đốc bệnh viện</b><em>(Ký, ghi rõ họ tên)</em><span className="mrf-sign-space" /><Field label="Họ và tên" /></div>
          <div><b>Bác sỹ khám bệnh</b><em>(Ký, ghi rõ họ tên)</em><span className="mrf-sign-space" /><Field label="Họ và tên" value={visit?.doctorName} /></div>
        </div>
      </div>
    </section>

    <section aria-labelledby="mrf-extra-heading">
      <div className="mrf-section-title"><h2 id="mrf-extra-heading">THÔNG TIN BỔ SUNG</h2></div>
      <div className="mrf-body mrf-supplement">
        <Field label="Kết luận và hướng điều trị đã ghi nhận" value={visit?.conclusion} />
        <Field label="Lời dặn bệnh nhân" value={visit?.advice} />
        <Field label="Ngày tái khám đề nghị" value={dateLabel(visit?.suggestedReexamDate)} />
        <Field label="Bác sĩ khám" value={visit?.doctorName} />
        {record?.bloodType?.trim() && <Field label="Nhóm máu đã lưu" value={record.bloodType} />}
        {record?.heightCm != null && <Field label="Chiều cao đã lưu" value={`${numberLabel(record.heightCm)} cm`} />}
        {prescriptions.length > 0 && <div className="mrf-prescriptions">
          <table className="mrf-medications">
            <caption>Thuốc đã kê trong lần khám</caption>
            <thead><tr><th scope="col">Thuốc</th><th scope="col">Liều và thời điểm dùng</th><th scope="col">Thời gian</th></tr></thead>
            <tbody>{prescriptions.map(prescription => prescription.items
              .filter(item => item.current !== false)
              .map(item => <tr key={`${prescription.prescriptionId}-${item.itemId}`}>
                <td>{item.medicineName}</td>
                <td>{item.dosage} {item.unit} · {item.scheduleTimes}
                  {item.instructions?.trim() && <p>{item.instructions}</p>}</td>
                <td>{dateLabel(prescription.startDate)} – {dateLabel(getPrescriptionItemEndDate(prescription.startDate, item.durationDays))}</td>
              </tr>))}</tbody>
          </table>
          {prescriptions.filter(prescription => prescription.notes?.trim()).map(prescription =>
            <Field key={prescription.prescriptionId} label="Ghi chú đơn thuốc" value={prescription.notes} />)}
        </div>}
        <div className="mrf-conditions" aria-label="Bệnh mạn tính đã ghi nhận">
          <span className="mrf-label">Bệnh mạn tính đã ghi nhận</span>
          {conditions.length === 0 && <Answer />}
          {conditions.map(condition => <div className="mrf-condition" key={condition.conditionId}>
            <strong>{condition.conditionName}</strong>
            <div className="mrf-condition-details">
              {condition.diagnosedDate && <span>Ngày chẩn đoán: {dateLabel(condition.diagnosedDate)}</span>}
              {condition.severity?.trim() && <span>Mức độ: {conditionSeverityLabel(condition.severity)}</span>}
              {condition.status === 'Active' && <span>Đang theo dõi</span>}
              {condition.status === 'Resolved' && <span>Đã ổn định</span>}
            </div>
            {condition.notes?.trim() && <p>{condition.notes}</p>}
          </div>)}
        </div>
      </div>
    </section>

    <section aria-labelledby="mrf-summary-heading">
      <div className="mrf-section-title"><h2 id="mrf-summary-heading">TỔNG KẾT BỆNH ÁN</h2></div>
      <div className="mrf-body">
        <Note name="summary-course" label="1. Quá trình bệnh lý và diễn biến lâm sàng" />
        <Note name="summary-results" label="2. Tóm tắt kết quả xét nghiệm cận lâm sàng có giá trị chẩn đoán" />
        <div className="mrf-history-group">
          <b>3. Chẩn đoán ra viện</b>
          <div className="mrf-diagnosis-line"><Note name="main-diagnosis" label="- Bệnh chính" /><Boxes count={4} label="Mã bệnh chính" /></div>
          <div className="mrf-diagnosis-line"><Note name="associated-diagnosis" label="- Bệnh kèm theo (nếu có)" /><Boxes count={4} label="Mã bệnh kèm theo" /></div>
        </div>
        <Note name="treatment-method" label="4. Phương pháp điều trị" />
        <Note name="discharge-state" label="5. Tình trạng người bệnh ra viện" />
        <Note name="future-regimen" label="6. Hướng điều trị và các chế độ tiếp theo" />
        <div className="mrf-handover">
          <table>
            <caption>Hồ sơ, phim, ảnh</caption>
            <thead><tr><th scope="col">Loại</th><th scope="col">Số tờ</th></tr></thead>
            <tbody>
              <tr><td>X-quang</td><td /></tr><tr><td>CT Scanner</td><td /></tr>
              <tr><td>Siêu âm</td><td /></tr><tr><td>Xét nghiệm</td><td /></tr>
              <tr><td>Khác ........................</td><td /></tr><tr><td>Toàn bộ hồ sơ</td><td /></tr>
            </tbody>
          </table>
          <div className="mrf-handover-signatures">
            <b>Người giao hồ sơ</b><span className="mrf-sign-space" /><Field label="Họ tên" />
            <b>Người nhận hồ sơ</b><span className="mrf-sign-space" /><Field label="Họ tên" />
          </div>
        </div>
        <div className="mrf-signature-date">Ngày ........ tháng ........ năm ........</div>
        <div className="mrf-signatures"><div /><div>
          <b>Bác sỹ điều trị</b><em>(Ký, ghi rõ họ tên)</em><span className="mrf-sign-space" /><Field label="Họ tên" />
        </div></div>
      </div>
    </section>
  </article>
}

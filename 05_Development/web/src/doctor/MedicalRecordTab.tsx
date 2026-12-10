import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import {
  addChronicCondition,
  fetchMedicalRecord,
  updateChronicCondition,
  updateMedicalRecord,
} from '../api/doctor/medicalRecord'
import { errorMessage, useI18n } from '../i18n/context'
import type { AppointmentSummary, ChronicCondition, MedicalRecord } from '../types/clinical'
import { Chip, IconCheck } from './DoctorUi'
import { fmtDay } from './doctorFormat'

interface Props {
  patientId: string
}

const BLOOD_TYPES = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']
const APPT_PAGE_SIZE = 5
const CONDITION_PAGE_SIZE = 5

function formatIsoDate(isoDate: string | null): string | null {
  if (!isoDate) return null
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

function appointmentStatusMeta(status: string): { label: string; tone: 'green' | 'blue' | 'grey' } {
  switch (status) {
    case 'Completed':
      return { label: 'Đã khám', tone: 'green' }
    case 'Booked':
      return { label: 'Đã đặt', tone: 'blue' }
    case 'CheckedIn':
      return { label: 'Đã check-in', tone: 'blue' }
    case 'Cancelled':
      return { label: 'Đã hủy', tone: 'grey' }
    default:
      return { label: status, tone: 'grey' }
  }
}

function severityTone(severity: string | null) {
  if (!severity) return 'grey' as const
  const lower = severity.toLowerCase()
  if (lower.includes('nặng') || lower.includes('severe') || lower.includes('high')) return 'red' as const
  if (lower.includes('vừa') || lower.includes('trung') || lower.includes('moderate')) return 'amber' as const
  return 'green' as const
}

function hasRecordData(record: MedicalRecord | null): boolean {
  if (!record) return false
  return Boolean(
    record.bloodType?.trim() ||
    record.allergies?.trim() ||
    record.pastDiagnoses?.trim() ||
    record.heightCm !== null ||
    record.weightKg !== null,
  )
}

/** Doctor medical record & chronic conditions tab (UC-14, UC-15), 2-column layout matching prototype. */
export default function MedicalRecordTab({ patientId }: Props) {
  const { t } = useI18n()

  // Left card: medical record form
  const [savedRecord, setSavedRecord] = useState<MedicalRecord | null>(null)
  const [editingRecord, setEditingRecord] = useState(true)
  const [bloodType, setBloodType] = useState('')
  const [allergies, setAllergies] = useState('')
  const [heightCm, setHeightCm] = useState('')
  const [weightKg, setWeightKg] = useState('')
  const [pastDiagnoses, setPastDiagnoses] = useState('')

  // Chronic conditions + modal form (add / edit)
  const [conditions, setConditions] = useState<ChronicCondition[]>([])
  const [conditionPage, setConditionPage] = useState(1)
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([])
  const [apptPage, setApptPage] = useState(1)
  const [showConditionModal, setShowConditionModal] = useState(false)
  const [editingCondition, setEditingCondition] = useState<ChronicCondition | null>(null)
  const [conditionName, setConditionName] = useState('')
  const [diagnosedDate, setDiagnosedDate] = useState('')
  const [severity, setSeverity] = useState('Nhẹ')
  const [conditionNotes, setConditionNotes] = useState('')
  const [conditionStatus, setConditionStatus] = useState<'Active' | 'Resolved'>('Active')

  const [loading, setLoading] = useState(true)
  const [savingRecord, setSavingRecord] = useState(false)
  const [savingCondition, setSavingCondition] = useState(false)
  const [todayIso] = useState(() => new Date().toISOString().slice(0, 10))
  const [conditionError, setConditionError] = useState('')
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function fillFromRecord(record: MedicalRecord) {
    setBloodType(record.bloodType ?? '')
    setAllergies(record.allergies ?? '')
    setHeightCm(record.heightCm !== null ? String(record.heightCm) : '')
    setWeightKg(record.weightKg !== null ? String(record.weightKg) : '')
    setPastDiagnoses(record.pastDiagnoses ?? '')
    setConditions(record.chronicConditions)
    setConditionPage(1)
    setAppointments(record.appointments)
    setApptPage(1)
  }

  useEffect(() => {
    fetchMedicalRecord(patientId)
      .then((data) => {
        fillFromRecord(data)
        setSavedRecord(data)
        setEditingRecord(!hasRecordData(data))
        setError('')
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setSavedRecord(null)
          setEditingRecord(true)
          setConditions([])
          setConditionPage(1)
          setAppointments([])
          setApptPage(1)
          setError('')
        } else {
          setError(errorMessage(t, err))
        }
      })
      .finally(() => {
        setLoading(false)
      })
  }, [patientId, t])

  function handleCancelEdit() {
    if (savedRecord) {
      fillFromRecord(savedRecord)
    }
    setEditingRecord(false)
    setError('')
  }

  async function handleSaveRecord(e: FormEvent) {
    e.preventDefault()
    if (!editingRecord) return

    setError('')
    setSuccess('')

    const cleanBloodType = bloodType.trim() || null
    const cleanAllergies = allergies.trim() || null
    const cleanPastDiagnoses = pastDiagnoses.trim() || null
    const heightRaw = heightCm.trim()
    const weightRaw = weightKg.trim()

    if (heightRaw && !/^\d+(\.\d+)?$/.test(heightRaw)) {
      setError('Chiều cao phải là số hợp lệ trong khoảng 120 – 210 cm.')
      return
    }
    if (weightRaw && !/^\d+(\.\d+)?$/.test(weightRaw)) {
      setError('Cân nặng phải là số hợp lệ trong khoảng 30 – 120 kg.')
      return
    }

    const parsedHeight = heightRaw ? Number(heightRaw) : null
    const parsedWeight = weightRaw ? Number(weightRaw) : null

    if (!cleanBloodType && !cleanAllergies && !cleanPastDiagnoses && parsedHeight === null && parsedWeight === null) {
      setError('Vui lòng nhập ít nhất một thông tin hồ sơ y tế.')
      return
    }
    if (cleanAllergies && cleanAllergies.length > 2000) {
      setError('Dị ứng đã biết không được vượt quá 2000 ký tự.')
      return
    }
    if (cleanAllergies && !/\p{L}/u.test(cleanAllergies)) {
      setError('Dị ứng đã biết phải chứa chữ cái (không chỉ gồm số hoặc ký tự đặc biệt).')
      return
    }
    if (cleanPastDiagnoses && cleanPastDiagnoses.length > 2000) {
      setError('Các chẩn đoán trước đây không được vượt quá 2000 ký tự.')
      return
    }
    if (cleanPastDiagnoses && !/\p{L}/u.test(cleanPastDiagnoses)) {
      setError('Các chẩn đoán trước đây phải chứa chữ cái hợp lệ.')
      return
    }
    if (parsedHeight !== null && (parsedHeight < 120 || parsedHeight > 210)) {
      setError('Chiều cao phải nằm trong khoảng 120 – 210 cm.')
      return
    }
    if (parsedWeight !== null && (parsedWeight < 30 || parsedWeight > 120)) {
      setError('Cân nặng phải nằm trong khoảng 30 – 120 kg.')
      return
    }

    setSavingRecord(true)

    try {
      const updated = await updateMedicalRecord(patientId, {
        bloodType: cleanBloodType,
        allergies: cleanAllergies,
        heightCm: parsedHeight,
        weightKg: parsedWeight,
        pastDiagnoses: cleanPastDiagnoses,
      })
      fillFromRecord(updated)
      setSavedRecord(updated)
      setEditingRecord(false)
      setSuccess('Đã lưu hồ sơ y tế.')
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setSavingRecord(false)
    }
  }

  function openAddConditionModal() {
    setEditingCondition(null)
    setConditionName('')
    setDiagnosedDate('')
    setSeverity('Nhẹ')
    setConditionNotes('')
    setConditionStatus('Active')
    setConditionError('')
    setShowConditionModal(true)
  }

  function openEditConditionModal(item: ChronicCondition) {
    setEditingCondition(item)
    setConditionName(item.conditionName)
    setDiagnosedDate(item.diagnosedDate ?? '')
    setSeverity(item.severity ?? 'Nhẹ')
    setConditionNotes(item.notes ?? '')
    setConditionStatus(item.status === 'Resolved' ? 'Resolved' : 'Active')
    setConditionError('')
    setShowConditionModal(true)
  }

  function closeConditionModal() {
    if (savingCondition) return
    setShowConditionModal(false)
    setEditingCondition(null)
    setConditionError('')
  }

  async function handleSaveCondition(e: FormEvent) {
    e.preventDefault()
    setConditionError('')
    const cleanName = conditionName.trim()
    if (cleanName === '') {
      setConditionError('Vui lòng nhập tên bệnh mạn tính.')
      return
    }
    if (cleanName.length > 200) {
      setConditionError('Tên bệnh mạn tính không được vượt quá 200 ký tự.')
      return
    }
    if (!/\p{L}/u.test(cleanName)) {
      setConditionError('Tên bệnh mạn tính phải chứa chữ cái hợp lệ.')
      return
    }
    if (!editingCondition && !diagnosedDate) {
      setConditionError('Vui lòng chọn ngày chẩn đoán.')
      return
    }
    if (diagnosedDate && diagnosedDate > todayIso) {
      setConditionError('Ngày chẩn đoán không được nằm ở tương lai.')
      return
    }
    const cleanNotes = conditionNotes.trim() || null
    if (cleanNotes && cleanNotes.length > 2000) {
      setConditionError('Ghi chú không được vượt quá 2000 ký tự.')
      return
    }
    if (cleanNotes && !/\p{L}/u.test(cleanNotes)) {
      setConditionError('Ghi chú phải chứa chữ cái hợp lệ.')
      return
    }

    const targetStatus: 'Active' | 'Resolved' = editingCondition ? conditionStatus : 'Active'
    if (targetStatus === 'Active') {
      const duplicated = conditions.some(
        (c) =>
          c.status === 'Active' &&
          c.conditionId !== editingCondition?.conditionId &&
          c.conditionName.trim().toLowerCase() === cleanName.toLowerCase(),
      )
      if (duplicated) {
        setConditionError('Bệnh mạn tính này đang được theo dõi rồi.')
        return
      }
    }

    setSavingCondition(true)
    setError('')
    setSuccess('')

    try {
      if (editingCondition) {
        const updated = await updateChronicCondition(editingCondition.conditionId, {
          conditionName: cleanName,
          diagnosedDate: diagnosedDate || null,
          severity: severity.trim() || null,
          notes: cleanNotes,
          status: targetStatus,
        })
        setConditions(conditions.map((c) => (c.conditionId === updated.conditionId ? updated : c)))
        setShowConditionModal(false)
        setEditingCondition(null)
        setSuccess('Đã cập nhật bệnh mạn tính.')
      } else {
        const created = await addChronicCondition(patientId, {
          conditionName: cleanName,
          diagnosedDate: diagnosedDate || null,
          severity: severity.trim() || null,
          notes: cleanNotes,
        })
        const nextConditions = [...conditions, created]
        setConditions(nextConditions)
        setConditionPage(Math.max(1, Math.ceil(nextConditions.length / CONDITION_PAGE_SIZE)))
        setShowConditionModal(false)
        setSuccess('Đã thêm bệnh mạn tính.')
      }
    } catch (err) {
      setConditionError(errorMessage(t, err))
    } finally {
      setSavingCondition(false)
    }
  }

  if (loading) {
    return <div className="dr-card dr-section">Đang tải hồ sơ y tế...</div>
  }

  const apptTotalPages = Math.max(1, Math.ceil(appointments.length / APPT_PAGE_SIZE))
  const currentApptPage = Math.min(apptPage, apptTotalPages)
  const apptStart = (currentApptPage - 1) * APPT_PAGE_SIZE
  const visibleAppointments = appointments.slice(apptStart, apptStart + APPT_PAGE_SIZE)
  const apptFrom = appointments.length === 0 ? 0 : apptStart + 1
  const apptTo = Math.min(apptStart + APPT_PAGE_SIZE, appointments.length)

  const condTotalPages = Math.max(1, Math.ceil(conditions.length / CONDITION_PAGE_SIZE))
  const currentCondPage = Math.min(conditionPage, condTotalPages)
  const condStart = (currentCondPage - 1) * CONDITION_PAGE_SIZE
  const visibleConditions = conditions.slice(condStart, condStart + CONDITION_PAGE_SIZE)
  const condFrom = conditions.length === 0 ? 0 : condStart + 1
  const condTo = Math.min(condStart + CONDITION_PAGE_SIZE, conditions.length)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className="dr-card dr-section dr-msg dr-msg--err">{error}</div>}
      {success && <div className="dr-card dr-section dr-msg dr-msg--ok">{success}</div>}

      <div className="dr-cols">
        {/* Left card: Base medical record (Hồ sơ y tế nền) */}
        <form className="dr-card dr-section" onSubmit={handleSaveRecord} noValidate>
          <h3>Hồ sơ y tế nền</h3>

          <div className="dr-form-grid">
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-blood">Nhóm máu</label>
              <select id="mr-blood" className="dr-input" value={bloodType}
                disabled={!editingRecord || savingRecord}
                onChange={(e) => setBloodType(e.target.value)}>
                {BLOOD_TYPES.map((bt) => (
                  <option key={bt || 'empty'} value={bt}>{bt || 'Chưa rõ'}</option>
                ))}
              </select>
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-allergies">Dị ứng đã biết</label>
              <input id="mr-allergies" className="dr-input" value={allergies}
                disabled={!editingRecord || savingRecord}
                onChange={(e) => setAllergies(e.target.value)} placeholder="VD: Penicillin" />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-height">Chiều cao (cm)</label>
              <input id="mr-height" type="text" inputMode="decimal" className="dr-input" value={heightCm}
                disabled={!editingRecord || savingRecord}
                onChange={(e) => setHeightCm(e.target.value)} placeholder="156" />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-weight">Cân nặng (kg)</label>
              <input id="mr-weight" type="text" inputMode="decimal" className="dr-input" value={weightKg}
                disabled={!editingRecord || savingRecord}
                onChange={(e) => setWeightKg(e.target.value)} placeholder="58" />
            </div>
          </div>

          <div className="dr-field">
            <label className="dr-label" htmlFor="mr-past">Các chẩn đoán trước đây</label>
            <textarea id="mr-past" className="dr-textarea" value={pastDiagnoses}
              disabled={!editingRecord || savingRecord}
              onChange={(e) => setPastDiagnoses(e.target.value)}
              placeholder="Nhập các chẩn đoán trước đây" />
          </div>

          {!editingRecord ? (
            <button type="button" className="dr-btn dr-btn--soft dr-btn--block"
              onClick={() => { setEditingRecord(true); setSuccess(''); setError('') }}>
              Cập nhật hồ sơ
            </button>
          ) : hasRecordData(savedRecord) ? (
            <div className="dr-actions">
              <button type="submit" className="dr-btn" style={{ flex: 1, height: 42 }} disabled={savingRecord}>
                <IconCheck size={16} /> {savingRecord ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </button>
              <button type="button" className="dr-btn dr-btn--soft" style={{ height: 42 }}
                disabled={savingRecord} onClick={handleCancelEdit}>
                Hủy
              </button>
            </div>
          ) : (
            <button type="submit" className="dr-btn dr-btn--block" disabled={savingRecord}>
              <IconCheck size={16} /> {savingRecord ? 'Đang lưu...' : 'Lưu hồ sơ'}
            </button>
          )}
        </form>

        {/* Right card: Recent appointments (Lịch sử khám gần đây) */}
        <div className="dr-card dr-section">
          <h3>Lịch sử khám gần đây</h3>
          <div className="dr-table-wrap">
            <table className="dr-table">
              <thead>
                <tr>
                  <th>Thời gian</th>
                  <th>Bác sĩ</th>
                  <th>Trạng thái</th>
                  <th>Kết luận</th>
                </tr>
              </thead>
              <tbody>
                {visibleAppointments.map((a) => {
                  const st = appointmentStatusMeta(a.status)
                  const summary = a.conclusion?.trim() || a.findings?.trim()
                  return (
                    <tr key={a.appointmentId}>
                      <td>{fmtDay(a.scheduledStart, true)}</td>
                      <td>{a.doctorName ?? <span className="dr-muted">Chưa rõ</span>}</td>
                      <td><Chip tone={st.tone}>{st.label}</Chip></td>
                      <td>{summary ? summary : <span className="dr-muted">Chưa có</span>}</td>
                    </tr>
                  )
                })}
                {appointments.length === 0 && (
                  <tr><td colSpan={4} className="dr-empty">Chưa có lịch sử khám.</td></tr>
                )}
              </tbody>
            </table>
          </div>
          {appointments.length > APPT_PAGE_SIZE && (
            <div className="dr-pagination" style={{ margin: '0 -18px -18px', borderRadius: '0 0 14px 14px' }}>
              <span>
                Hiển thị <strong>{apptFrom}–{apptTo}</strong> / <strong>{appointments.length}</strong> lần khám
              </span>
              <div className="dr-pagination__pages">
                <button type="button" className="dr-pg" disabled={currentApptPage <= 1}
                  onClick={() => setApptPage((p) => Math.max(1, p - 1))}>
                  Trước
                </button>
                {Array.from({ length: apptTotalPages }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button"
                    className={`dr-pg${n === currentApptPage ? ' dr-pg--on' : ''}`}
                    onClick={() => setApptPage(n)}>
                    {n}
                  </button>
                ))}
                <button type="button" className="dr-pg" disabled={currentApptPage >= apptTotalPages}
                  onClick={() => setApptPage((p) => Math.min(apptTotalPages, p + 1))}>
                  Sau
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Full-width card: Chronic conditions (Bệnh mạn tính) */}
      <div className="dr-card dr-section">
        <div className="dr-section__head">
          <h3>Bệnh mạn tính</h3>
          <button type="button" className="dr-btn dr-btn--soft" onClick={openAddConditionModal}>
            + Thêm bệnh
          </button>
        </div>

        <div className="dr-table-wrap">
          <table className="dr-table">
            <thead>
              <tr>
                <th>Bệnh mạn tính</th>
                <th>Ngày chẩn đoán</th>
                <th>Mức độ</th>
                <th>Ghi chú</th>
                <th>Trạng thái</th>
                <th className="dr-table__right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visibleConditions.map((c) => (
                <tr key={c.conditionId}>
                  <td className="dr-name-cell"><strong>{c.conditionName}</strong></td>
                  <td className="dr-nowrap">{formatIsoDate(c.diagnosedDate) ?? <span className="dr-muted">Chưa rõ</span>}</td>
                  <td className="dr-nowrap">
                    {c.severity ? <Chip tone={severityTone(c.severity)}>{c.severity}</Chip> : <span className="dr-muted">—</span>}
                  </td>
                  <td className="dr-note-cell" title={c.notes?.trim() || undefined}>
                    {c.notes?.trim() ? <span className="dr-clamp-2">{c.notes}</span> : <span className="dr-muted">Trống</span>}
                  </td>
                  <td className="dr-nowrap">
                    <Chip tone={c.status === 'Active' ? 'blue' : 'green'}>
                      {c.status === 'Active' ? 'Đang theo dõi' : 'Đã ổn định'}
                    </Chip>
                  </td>
                  <td className="dr-table__right dr-nowrap">
                    <button type="button" className="dr-btn dr-btn--soft dr-btn--sm"
                      onClick={() => openEditConditionModal(c)}>
                      Sửa
                    </button>
                  </td>
                </tr>
              ))}
              {conditions.length === 0 && (
                <tr><td colSpan={6} className="dr-empty">Chưa có bệnh mạn tính nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {conditions.length > CONDITION_PAGE_SIZE && (
          <div className="dr-pagination" style={{ margin: '0 -18px -18px', borderRadius: '0 0 14px 14px' }}>
            <span>
              Hiển thị <strong>{condFrom}–{condTo}</strong> / <strong>{conditions.length}</strong> bệnh mạn tính
            </span>
            <div className="dr-pagination__pages">
              <button type="button" className="dr-pg" disabled={currentCondPage <= 1}
                onClick={() => setConditionPage((p) => Math.max(1, p - 1))}>
                Trước
              </button>
              {Array.from({ length: condTotalPages }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button"
                  className={`dr-pg${n === currentCondPage ? ' dr-pg--on' : ''}`}
                  onClick={() => setConditionPage(n)}>
                  {n}
                </button>
              ))}
              <button type="button" className="dr-pg" disabled={currentCondPage >= condTotalPages}
                onClick={() => setConditionPage((p) => Math.min(condTotalPages, p + 1))}>
                Sau
              </button>
            </div>
          </div>
        )}
      </div>

      {showConditionModal && (
        <div className="dr-modal-backdrop" onClick={closeConditionModal}>
          <form
            className="dr-modal"
            onSubmit={handleSaveCondition}
            onClick={(e) => e.stopPropagation()}
            noValidate
          >
            <div className="dr-modal__head">
              <h3>{editingCondition ? 'Cập nhật bệnh mạn tính' : 'Thêm bệnh mạn tính'}</h3>
              <button type="button" className="dr-modal__close" onClick={closeConditionModal} aria-label="Đóng">
                ✕
              </button>
            </div>

            {conditionError && <div className="dr-msg dr-msg--err">{conditionError}</div>}

            <div className="dr-field">
              <label className="dr-label" htmlFor="cc-name">Tên bệnh mạn tính *</label>
              <input id="cc-name" className="dr-input" value={conditionName}
                onChange={(e) => setConditionName(e.target.value)}
                placeholder="VD: Tăng huyết áp, Đái tháo đường type 2" />
            </div>

            <div className="dr-form-grid">
              <div className="dr-field">
                <label className="dr-label" htmlFor="cc-date">
                  {editingCondition ? 'Ngày chẩn đoán' : 'Ngày chẩn đoán *'}
                </label>
                <input id="cc-date" type="date" max={todayIso}
                  className="dr-input" value={diagnosedDate}
                  onChange={(e) => setDiagnosedDate(e.target.value)} />
              </div>
              <div className="dr-field">
                <label className="dr-label" htmlFor="cc-severity">Mức độ</label>
                <select id="cc-severity" className="dr-input" value={severity}
                  onChange={(e) => setSeverity(e.target.value)}>
                  <option value="Nhẹ">Nhẹ</option>
                  <option value="Vừa">Vừa</option>
                  <option value="Nặng">Nặng</option>
                </select>
              </div>
            </div>

            {editingCondition && (
              <div className="dr-field">
                <label className="dr-label" htmlFor="cc-status">Trạng thái</label>
                <select id="cc-status" className="dr-input" value={conditionStatus}
                  onChange={(e) => setConditionStatus(e.target.value as 'Active' | 'Resolved')}>
                  <option value="Active">Đang theo dõi</option>
                  <option value="Resolved">Đã ổn định</option>
                </select>
              </div>
            )}

            <div className="dr-field">
              <label className="dr-label" htmlFor="cc-notes">Ghi chú</label>
              <textarea id="cc-notes" className="dr-textarea" style={{ minHeight: 150 }}
                value={conditionNotes} onChange={(e) => setConditionNotes(e.target.value)}
                placeholder="VD: Theo dõi huyết áp mỗi sáng" />
            </div>

            <div className="dr-modal__foot">
              <button type="button" className="dr-btn dr-btn--soft"
                disabled={savingCondition} onClick={closeConditionModal}>
                Hủy
              </button>
              <button type="submit" className="dr-btn" disabled={savingCondition}>
                {savingCondition ? 'Đang lưu...' : editingCondition ? 'Cập nhật' : 'Lưu bệnh mạn tính'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}

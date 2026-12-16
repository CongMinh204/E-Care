import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { addChronicCondition, fetchMedicalRecord, updateChronicCondition } from '../api/doctor/medicalRecord'
import { errorMessage } from '../i18n/errors'
import type { ChronicCondition, PatientProfile } from '../types/clinical'
import { Chip } from './DoctorUi'
import { getMedicalRecordErrorMessage } from './clinicalErrors'
import { conditionSeverityLabel } from './conditionSeverity'
import '../css/chronicConditions.css'

interface Props {
  patientId: string
  profile: PatientProfile | null
  profileLoading: boolean
  profileError: string
  onRetryProfile: () => void
}

const CONDITION_PAGE_SIZE = 5

function formatIsoDate(value: string | null): string {
  if (!value) return 'Chưa rõ'
  const [year, month, day] = value.split('-')
  return `${day}/${month}/${year}`
}

function severityTone(severity: string | null) {
  if (!severity) return 'grey' as const
  const lower = severity.toLowerCase()
  if (lower.includes('nặng') || lower.includes('severe') || lower.includes('high')) return 'red' as const
  if (lower.includes('vừa') || lower.includes('trung') || lower.includes('moderate')) return 'amber' as const
  return 'green' as const
}

function clinicToday(): string {
  return new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' })
}

export default function ChronicConditionsTab({ patientId, profile, profileLoading, profileError, onRetryProfile }: Props): React.JSX.Element {
  const [conditions, setConditions] = useState<ChronicCondition[]>([])
  const [conditionPage, setConditionPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [retry, setRetry] = useState(0)
  const [showConditionModal, setShowConditionModal] = useState(false)
  const [editingCondition, setEditingCondition] = useState<ChronicCondition | null>(null)
  const [conditionName, setConditionName] = useState('')
  const [diagnosedDate, setDiagnosedDate] = useState('')
  const [severity, setSeverity] = useState('Nhẹ')
  const [conditionNotes, setConditionNotes] = useState('')
  const [conditionStatus, setConditionStatus] = useState<'Active' | 'Resolved'>('Active')
  const [conditionError, setConditionError] = useState('')
  const [savingCondition, setSavingCondition] = useState(false)
  const [success, setSuccess] = useState('')
  const [todayIso, setTodayIso] = useState(clinicToday)
  const conditionDialog = useRef<HTMLDialogElement>(null)
  const savingRequest = useRef(false)
  const scope = useRef(0)
  const canEdit = !loading && !loadError && !profileLoading && !profileError && profile !== null

  useEffect(() => {
    const requestScope = ++scope.current
    setLoading(true)
    setLoadError('')
    setConditions([])
    setConditionPage(1)
    setShowConditionModal(false)
    setSuccess('')
    savingRequest.current = false
    setSavingCondition(false)
    fetchMedicalRecord(patientId)
      .then((record) => {
        if (scope.current !== requestScope) return
        setConditions([...(record.chronicConditions ?? [])].sort((a, b) => a.conditionId - b.conditionId))
      })
      .catch((err) => {
        if (scope.current !== requestScope) return
        setLoadError(getMedicalRecordErrorMessage(err) ?? errorMessage(err))
      })
      .finally(() => { if (scope.current === requestScope) setLoading(false) })
    return () => { scope.current = requestScope + 1 }
  }, [patientId, retry])

  useEffect(() => {
    if (!showConditionModal) return
    const dialog = conditionDialog.current
    const opener = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [showConditionModal])

  function openAddConditionModal() {
    if (!canEdit || savingRequest.current) return
    setTodayIso(clinicToday())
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
    if (!canEdit || savingRequest.current) return
    setTodayIso(clinicToday())
    setEditingCondition(item)
    setConditionName(item.conditionName)
    setDiagnosedDate(item.diagnosedDate ?? '')
    setSeverity(item.severity ?? '')
    setConditionNotes(item.notes ?? '')
    setConditionStatus(item.status === 'Resolved' ? 'Resolved' : 'Active')
    setConditionError('')
    setShowConditionModal(true)
  }

  function closeConditionModal() {
    if (savingRequest.current) return
    setShowConditionModal(false)
    setEditingCondition(null)
    setConditionError('')
  }

  async function handleSaveCondition(e: FormEvent) {
    e.preventDefault()
    if (!showConditionModal || !canEdit || savingRequest.current) return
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
    if (diagnosedDate && diagnosedDate > clinicToday()) {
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

    savingRequest.current = true
    const requestScope = scope.current
    setSavingCondition(true)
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
        if (scope.current !== requestScope) return
        setConditions((current) => current.map((c) => (c.conditionId === updated.conditionId ? updated : c)))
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
        if (scope.current !== requestScope) return
        const nextConditions = [...conditions, created].sort((a, b) => a.conditionId - b.conditionId)
        setConditions(nextConditions)
        setConditionPage(Math.max(1, Math.ceil(nextConditions.length / CONDITION_PAGE_SIZE)))
        setShowConditionModal(false)
        setSuccess('Đã thêm bệnh mạn tính.')
      }
    } catch (err) {
      if (scope.current !== requestScope) return
      setConditionError(getMedicalRecordErrorMessage(err) ?? errorMessage(err))
    } finally {
      if (scope.current === requestScope) {
        savingRequest.current = false
        setSavingCondition(false)
      }
    }
  }

  const condTotalPages = Math.max(1, Math.ceil(conditions.length / CONDITION_PAGE_SIZE))
  const currentCondPage = Math.min(conditionPage, condTotalPages)
  const condStart = (currentCondPage - 1) * CONDITION_PAGE_SIZE
  const visibleConditions = conditions.slice(condStart, condStart + CONDITION_PAGE_SIZE)
  const condFrom = conditions.length === 0 ? 0 : condStart + 1
  const condTo = Math.min(condStart + CONDITION_PAGE_SIZE, conditions.length)

  const activeCount = conditions.filter((condition) => condition.status === 'Active').length
  const resolvedCount = conditions.filter((condition) => condition.status === 'Resolved').length

  return (
    <section className="dr-card dr-conditions" aria-labelledby="conditions-heading">
      <header className="dr-conditions-head">
        <div>
          <h2 id="conditions-heading">Bệnh mạn tính</h2>
          <p className="dr-conditions-summary">{!loading && !loadError
            ? `${conditions.length} bệnh · ${activeCount} đang theo dõi · ${resolvedCount} đã ổn định`
            : 'Danh sách bệnh mạn tính của bệnh nhân'}</p>
        </div>
        <button type="button" className="dr-btn" disabled={!canEdit || savingCondition} onClick={openAddConditionModal}>Thêm bệnh</button>
      </header>
      {profileLoading && <p className="dr-conditions-message dr-muted">Đang tải thông tin bệnh nhân...</p>}
      {!profileLoading && profileError && <div className="dr-conditions-message" role="alert">
        <p className="dr-danger">{profileError}</p>
        <button type="button" className="dr-btn dr-btn--soft" onClick={onRetryProfile}>Thử lại thông tin bệnh nhân</button>
      </div>}
      {success && <p className="dr-conditions-message dr-msg--ok" role="status">{success}</p>}
      {loading ? <p className="dr-conditions-message dr-muted">Đang tải bệnh mạn tính...</p> : loadError ? (
        <div className="dr-conditions-message" role="alert">
          <p className="dr-danger">Không tải được bệnh mạn tính. {loadError}</p>
          <button type="button" className="dr-btn dr-btn--soft" onClick={() => setRetry((value) => value + 1)}>Thử lại</button>
        </div>
      ) : conditions.length === 0 ? (
        <div className="dr-conditions-empty"><h3>Chưa có bệnh mạn tính</h3><p>Bệnh mạn tính của bệnh nhân sẽ được hiển thị tại đây.</p></div>
      ) : (
        <>
          <div className="dr-conditions-table-wrap" tabIndex={0} role="region" aria-label="Bảng bệnh mạn tính">
            <table className="dr-table dr-conditions-table" aria-label="Danh sách bệnh mạn tính">
              <thead><tr><th scope="col">Tên bệnh</th><th scope="col">Ngày chẩn đoán</th><th scope="col">Mức độ</th><th scope="col">Trạng thái</th><th scope="col">Thao tác</th></tr></thead>
              <tbody>{visibleConditions.map((condition) => (
                <tr key={condition.conditionId}>
                  <td><strong className="dr-condition-name">{condition.conditionName}</strong>
                    {condition.notes?.trim() && <p className="dr-condition-note">{condition.notes}</p>}</td>
                  <td className="dr-nowrap">{formatIsoDate(condition.diagnosedDate)}</td>
                  <td><Chip tone={severityTone(condition.severity)}>{condition.severity ? conditionSeverityLabel(condition.severity) : 'Chưa rõ mức độ'}</Chip></td>
                  <td><Chip tone={condition.status === 'Active' ? 'blue' : 'green'}>{condition.status === 'Active' ? 'Đang theo dõi' : 'Đã ổn định'}</Chip></td>
                  <td><button type="button" className="dr-btn dr-btn--soft dr-btn--sm" disabled={!canEdit || savingCondition}
                    onClick={() => openEditConditionModal(condition)} aria-label={`Sửa bệnh ${condition.conditionName}`}>Sửa</button></td>
                </tr>
              ))}</tbody>
            </table>
          </div>
          {conditions.length > CONDITION_PAGE_SIZE && (
            <div className="dr-pagination">
              <span>
                Hiển thị <strong>{condFrom}–{condTo}</strong> / <strong>{conditions.length}</strong> bệnh mạn tính
              </span>
              <div className="dr-pagination__pages">
                <button type="button" className="dr-pg" disabled={savingCondition || currentCondPage <= 1}
                  onClick={() => setConditionPage((p) => Math.max(1, p - 1))}>
                  Trước
                </button>
                {Array.from({ length: condTotalPages }, (_, i) => i + 1).map((n) => (
                  <button key={n} type="button"
                    className={`dr-pg${n === currentCondPage ? ' dr-pg--on' : ''}`}
                    disabled={savingCondition} onClick={() => setConditionPage(n)}>
                    {n}
                  </button>
                ))}
                <button type="button" className="dr-pg" disabled={savingCondition || currentCondPage >= condTotalPages}
                  onClick={() => setConditionPage((p) => Math.min(condTotalPages, p + 1))}>
                  Sau
                </button>
              </div>
            </div>
          )}
        </>
      )}
      {showConditionModal && (
        <dialog ref={conditionDialog} className="dr-modal dr-conditions-modal" aria-labelledby="condition-modal-title"
          onCancel={(event) => { event.preventDefault(); closeConditionModal() }}>
          <form className="dr-conditions-modal-form" onSubmit={handleSaveCondition} noValidate>
            <div className="dr-modal__head">
              <h3 id="condition-modal-title">{editingCondition ? 'Cập nhật bệnh mạn tính' : 'Thêm bệnh mạn tính'}</h3>
              <button type="button" className="dr-modal__close" disabled={savingCondition} onClick={closeConditionModal} aria-label="Đóng">
                ✕
              </button>
            </div>

            {conditionError && <div className="dr-msg dr-msg--err" role="alert">{conditionError}</div>}

            <div className="dr-field">
              <label className="dr-label" htmlFor="cc-name">Tên bệnh mạn tính *</label>
              <input id="cc-name" className="dr-input" required disabled={savingCondition} value={conditionName}
                onChange={(e) => setConditionName(e.target.value)}
                placeholder="VD: Tăng huyết áp, Đái tháo đường type 2" />
            </div>

            <div className="dr-form-grid">
              <div className="dr-field">
                <label className="dr-label" htmlFor="cc-date">
                  {editingCondition ? 'Ngày chẩn đoán' : 'Ngày chẩn đoán *'}
                </label>
                <input id="cc-date" type="date" max={todayIso} required={!editingCondition} disabled={savingCondition}
                  className="dr-input" value={diagnosedDate}
                  onChange={(e) => setDiagnosedDate(e.target.value)} />
              </div>
              <div className="dr-field">
                <label className="dr-label" htmlFor="cc-severity">Mức độ</label>
                <select id="cc-severity" disabled={savingCondition} className="dr-input" value={severity}
                  onChange={(e) => setSeverity(e.target.value)}>
                  {!['Nhẹ', 'Vừa', 'Nặng'].includes(conditionSeverityLabel(severity)) && (
                    <option value={severity}>{conditionSeverityLabel(severity)}</option>
                  )}
                  {['Nhẹ', 'Vừa', 'Nặng'].map(label => (
                    <option key={label} value={conditionSeverityLabel(severity) === label ? severity : label}>{label}</option>
                  ))}
                </select>
              </div>
            </div>

            {editingCondition && (
              <div className="dr-field">
                <label className="dr-label" htmlFor="cc-status">Trạng thái</label>
                <select id="cc-status" disabled={savingCondition} className="dr-input" value={conditionStatus}
                  onChange={(e) => setConditionStatus(e.target.value as 'Active' | 'Resolved')}>
                  <option value="Active">Đang theo dõi</option>
                  <option value="Resolved">Đã ổn định</option>
                </select>
              </div>
            )}

            <div className="dr-field">
              <label className="dr-label" htmlFor="cc-notes">Ghi chú</label>
              <textarea id="cc-notes" disabled={savingCondition} className="dr-textarea" style={{ minHeight: 150 }}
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
        </dialog>
      )}
    </section>
  )
}

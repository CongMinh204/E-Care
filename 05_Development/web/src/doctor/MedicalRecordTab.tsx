import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import {
  addChronicCondition,
  fetchLatestVitals,
  fetchMedicalRecord,
  openMedicalRecordPdf,
  updateChronicCondition,
  updateMedicalRecord,
} from '../api/doctor/medicalRecord'
import { errorMessage } from '../i18n/errors'
import type { ChronicCondition, LatestVitals, MedicalRecord, PatientProfile } from '../types/clinical'
import { Chip, IconCheck, IconPulse } from './DoctorUi'
import { getMedicalRecordErrorMessage } from './clinicalErrors'
import { conditionSeverityLabel } from './conditionSeverity'

interface Props {
  patientId: string
  profile: PatientProfile | null
  profileLoading: boolean
  profileError: string
  onRetryProfile: () => void
}

const CONDITION_PAGE_SIZE = 5

function formatIsoDate(isoDate: string | null | undefined): string | null {
  if (!isoDate) return null
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

function severityTone(severity: string | null) {
  if (!severity) return 'grey' as const
  const lower = severity.toLowerCase()
  if (lower.includes('nặng') || lower.includes('severe') || lower.includes('high')) return 'red' as const
  if (lower.includes('vừa') || lower.includes('trung') || lower.includes('moderate')) return 'amber' as const
  return 'green' as const
}

/** One outpatient record; only the clinical history and chronic conditions are editable. */
export default function MedicalRecordTab({ patientId, profile, profileLoading, profileError, onRetryProfile }: Props) {

  const [savedRecord, setSavedRecord] = useState<MedicalRecord | null>(null)
  // Latest finished visit, kept apart because it exists even before a record is saved.
  const [latestVisit, setLatestVisit] = useState<MedicalRecord['latestCompletedVisit'] | null>(null)
  const [editingRecord, setEditingRecord] = useState(false)
  const [allergies, setAllergies] = useState('')
  const [pastDiagnoses, setPastDiagnoses] = useState('')

  // Chronic conditions + modal form (add / edit)
  const [conditions, setConditions] = useState<ChronicCondition[]>([])
  const [conditionPage, setConditionPage] = useState(1)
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
  const [todayIso] = useState(() => new Date().toLocaleDateString('en-CA', { timeZone: 'Asia/Ho_Chi_Minh' }))
  const [conditionError, setConditionError] = useState('')
  const [loadError, setLoadError] = useState('')
  const [recordRetry, setRecordRetry] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [latestVitals, setLatestVitals] = useState<LatestVitals | null>(null)
  const [vitalsLoading, setVitalsLoading] = useState(true)
  const [vitalsError, setVitalsError] = useState('')
  const [openingPdf, setOpeningPdf] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const recordDialog = useRef<HTMLDialogElement>(null)
  const conditionDialog = useRef<HTMLDialogElement>(null)
  const canEdit = !loading && !loadError && !profileLoading && !profileError && profile !== null

  async function handleOpenPdf() {
    if (openingPdf || loading || loadError) return
    setOpeningPdf(true)
    setPdfError('')
    try {
      await openMedicalRecordPdf(patientId)
    } catch (err) {
      setPdfError(getMedicalRecordErrorMessage(err) ?? errorMessage(err))
    } finally {
      setOpeningPdf(false)
    }
  }

  function fillFromRecord(record: MedicalRecord) {
    setAllergies(record.allergies ?? '')
    setPastDiagnoses(record.pastDiagnoses ?? '')
    setConditions(record.chronicConditions)
    setConditionPage(1)
  }

  useEffect(() => {
    let active = true
    fetchMedicalRecord(patientId)
      .then((data) => {
        if (!active) return
        fillFromRecord(data)
        setSavedRecord(data.medicalRecordId == null ? null : data)
        setLatestVisit(data.latestCompletedVisit ?? null)
        setEditingRecord(false)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        if (err instanceof ApiError && err.status === 404) {
          setSavedRecord(null)
          setEditingRecord(false)
          setAllergies('')
          setPastDiagnoses('')
          setConditions([])
          setConditionPage(1)
          setError('')
        } else {
          setLoadError(getMedicalRecordErrorMessage(err) ?? errorMessage(err))
        }
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [patientId, recordRetry])

  useEffect(() => {
    let active = true
    let pending = false
    async function refreshVitals() {
      if (document.hidden || pending) return
      pending = true
      try {
        const reading = await fetchLatestVitals(patientId)
        if (!active) return
        setLatestVitals(reading)
        setVitalsError('')
      } catch (err) {
        if (!active) return
        setLatestVitals(null)
        setVitalsError(`Không tải được dữ liệu. ${errorMessage(err)}`)
      } finally {
        pending = false
        if (active) setVitalsLoading(false)
      }
    }
    void refreshVitals()
    const timer = window.setInterval(() => { void refreshVitals() }, 5000)
    document.addEventListener('visibilitychange', refreshVitals)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refreshVitals)
    }
  }, [patientId])

  useEffect(() => {
    if (!editingRecord) return
    const dialog = recordDialog.current
    const opener = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [editingRecord])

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

  function handleCancelEdit() {
    if (savingRecord) return
    setAllergies(savedRecord?.allergies ?? '')
    setPastDiagnoses(savedRecord?.pastDiagnoses ?? '')
    setEditingRecord(false)
    setError('')
  }

  async function handleSaveRecord(e: FormEvent) {
    e.preventDefault()
    if (!editingRecord || !canEdit || savingRecord || savingCondition) return

    setError('')
    setSuccess('')

    const cleanAllergies = allergies.trim() || null
    const cleanPastDiagnoses = pastDiagnoses.trim() || null
    if (!cleanAllergies && !cleanPastDiagnoses && savedRecord?.weightKg == null) {
      setError('Vui lòng nhập ít nhất một thông tin hồ sơ y tế.')
      return
    }
    if (cleanAllergies && cleanAllergies.length > 2000) {
      setError('Dị ứng không được vượt quá 2000 ký tự.')
      return
    }
    if (cleanAllergies && !/\p{L}/u.test(cleanAllergies)) {
      setError('Dị ứng phải chứa chữ cái (không chỉ gồm số hoặc ký tự đặc biệt).')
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
    setSavingRecord(true)

    try {
      const updated = await updateMedicalRecord(patientId, {
        bloodType: savedRecord?.bloodType ?? null,
        allergies: cleanAllergies,
        heightCm: savedRecord?.heightCm ?? null,
        weightKg: savedRecord?.weightKg ?? null,
        pastDiagnoses: cleanPastDiagnoses,
      })
      setAllergies(updated.allergies ?? '')
      setPastDiagnoses(updated.pastDiagnoses ?? '')
      setSavedRecord(updated)
      setEditingRecord(false)
      setSuccess('Đã lưu hồ sơ y tế.')
    } catch (err) {
      setError(getMedicalRecordErrorMessage(err) ?? errorMessage(err))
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
    if (!canEdit || savingRecord || savingCondition) return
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
        if (!savedRecord) {
          try {
            const record = await fetchMedicalRecord(patientId)
            setSavedRecord(record)
          } catch (err) {
            setLoadError(errorMessage(err))
          }
        }
      }
    } catch (err) {
      setConditionError(getMedicalRecordErrorMessage(err) ?? errorMessage(err))
    } finally {
      setSavingCondition(false)
    }
  }

  const condTotalPages = Math.max(1, Math.ceil(conditions.length / CONDITION_PAGE_SIZE))
  const currentCondPage = Math.min(conditionPage, condTotalPages)
  const condStart = (currentCondPage - 1) * CONDITION_PAGE_SIZE
  const visibleConditions = conditions.slice(condStart, condStart + CONDITION_PAGE_SIZE)
  const condFrom = conditions.length === 0 ? 0 : condStart + 1
  const condTo = Math.min(condStart + CONDITION_PAGE_SIZE, conditions.length)

  const latestCompleted = savedRecord?.latestCompletedVisit ?? latestVisit ?? null
  let arrival = 'Chưa ghi nhận'
  if (latestCompleted?.checkInTime) {
    const [date, time] = latestCompleted.checkInTime.split('T')
    const [year, month, day] = date.split('-')
    arrival = `${time.slice(0, 2)} giờ ${time.slice(3, 5)} phút, ngày ${day} tháng ${month} năm ${year}`
  }
  let age: number | null = null
  if (profile?.dateOfBirth) {
    const [year, month, day] = profile.dateOfBirth.split('-').map((part) => Number(part))
    const [currentYear, currentMonth, currentDay] = todayIso.split('-').map((part) => Number(part))
    age = currentYear - year
    if (currentMonth < month || (currentMonth === month && currentDay < day)) age--
  }
  let vitalsMessage = 'Chưa có dữ liệu'
  if (vitalsLoading) vitalsMessage = 'Đang tải chỉ số...'
  else if (vitalsError) vitalsMessage = vitalsError
  else if (latestVitals) vitalsMessage = 'Số đo đã lưu gần nhất'
  let measuredAtLabel = ''
  if (latestVitals) {
    const [date, time] = latestVitals.measuredAt.split('T')
    measuredAtLabel = `${time.slice(0, 5)} · ${formatIsoDate(date)}`
  }
  const busy = savingRecord || savingCondition

  return (
    <div className="dr-record-page">
      <article className="dr-card dr-record" aria-label="Bệnh án ngoại trú">
        <header className="dr-record-header">
          <div className="dr-record-header-top">
            <strong className="dr-record-facility">Trung Tâm Y Tế: Chăm Sóc Người Cao Tuổi</strong>
            <div className="dr-record-header-actions">
              <div className="dr-record-code">Mã bệnh nhân:<strong>{profile?.patientCode ?? '—'}</strong></div>
              <button type="button" className="dr-btn" disabled={openingPdf || loading || !!loadError}
                onClick={handleOpenPdf}>{openingPdf ? 'Đang mở...' : 'Xem / In PDF'}</button>
            </div>
          </div>
          <h1>BỆNH ÁN NGOẠI TRÚ</h1>
          {latestCompleted?.specialty && <p className="dr-record-department"><span>Chuyên khoa:</span> {latestCompleted.specialty}</p>}
          {pdfError && <p role="alert" className="dr-danger">{pdfError}</p>}
        </header>

        <section className="dr-record-section" aria-labelledby="mr-admin-heading">
          <div className="dr-record-section-head"><h2 id="mr-admin-heading">Hành chính</h2></div>
          <div className="dr-record-body">
            {profileLoading ? <p className="dr-muted">Đang tải thông tin hành chính...</p> : profileError ? (
              <div role="alert">
                <p className="dr-danger">{profileError}</p>
                <button type="button" className="dr-btn dr-btn--soft" onClick={onRetryProfile}>Thử lại</button>
              </div>
            ) : (
              <dl className="dr-record-admin">
                <div><dt>Họ và tên</dt><dd className="dr-record-patient-name">{profile?.fullName || 'Chưa ghi nhận'}</dd></div>
                <div><dt>Ngày sinh / Tuổi</dt><dd>{formatIsoDate(profile?.dateOfBirth) ?? 'Chưa ghi nhận'}{age !== null && ` · ${age} tuổi`}</dd></div>
                <div><dt>Giới tính</dt><dd>{profile?.gender === 'Male' ? 'Nam' : profile?.gender === 'Female' ? 'Nữ' : profile?.gender || 'Chưa ghi nhận'}</dd></div>
                <div><dt>Số điện thoại</dt><dd>{profile?.phone || 'Chưa ghi nhận'}</dd></div>
                <div><dt>Địa chỉ</dt><dd>{profile?.address || 'Chưa ghi nhận'}</dd></div>
                <div><dt>CCCD</dt><dd>{profile?.cccd?.trim() || 'Chưa ghi nhận'}</dd></div>
                <div className="dr-record-span2"><dt>Liên hệ khẩn cấp</dt><dd>{profile?.emergencyContact || 'Chưa ghi nhận'}</dd></div>
                <div><dt>Bác sĩ phụ trách</dt><dd>{profile?.responsibleDoctorName || 'Chưa ghi nhận'}</dd></div>
              </dl>
            )}
            <div className="dr-record-arrival"><span>Đến khám bệnh lúc:</span><strong>{arrival}</strong></div>
            <div className="dr-record-referral">
              <p><span>Chẩn đoán của nơi giới thiệu:</span> Không có</p>
              <div className="dr-record-referral-options" role="img" aria-label="Tự đến, không có nơi giới thiệu">
                <span><i aria-hidden="true" />Y tế</span>
                <span><i className="dr-record-radio-selected" aria-hidden="true" />Tự đến</span>
              </div>
            </div>
          </div>
        </section>

        <section className="dr-record-section" aria-labelledby="mr-reason-heading">
          <div className="dr-record-section-head">
            <h2 id="mr-reason-heading">Lý do đi khám</h2>
            {latestCompleted && <span className="dr-record-meta">Lần đã khám gần nhất: {formatIsoDate(latestCompleted.scheduledStart.split('T')[0])}</span>}
          </div>
          <div className="dr-record-body">
            {loading ? <p className="dr-muted">Đang tải lần khám...</p> : loadError ? (
              <p className="dr-muted">Không tải được thông tin lần khám.</p>
            ) : latestCompleted ? (
              <p className="dr-record-text">{latestCompleted.reason || 'Chưa ghi nhận lý do đi khám.'}</p>
            ) : <p className="dr-muted">Chưa có lần khám hoàn tất.</p>}
          </div>
        </section>

        <section className="dr-record-section" aria-labelledby="mr-background-heading">
          <div className="dr-record-section-head">
            <h2 id="mr-background-heading">Hỏi bệnh</h2>
            <button type="button" className="dr-btn dr-btn--soft"
              disabled={!canEdit || busy}
              onClick={() => { setEditingRecord(true); setSuccess(''); setError('') }}>Cập nhật hồ sơ</button>
          </div>
          <div className="dr-record-body">
            {latestCompleted?.symptoms?.trim() && <div className="dr-record-history-block">
              <div className="dr-record-label">Quá trình bệnh lý</div>
              <p className="dr-record-text">{latestCompleted.symptoms}</p>
            </div>}
            <div className="dr-record-history-block">
              <div className="dr-record-label">Tiền sử bệnh</div>
              <p className="dr-record-text">{profileLoading ? 'Đang tải tiền sử bệnh...' : profileError ? 'Không tải được dữ liệu' : profile?.healthBackground || 'Chưa ghi nhận'}</p>
            </div>
            {loading ? <p className="dr-muted">Đang tải hồ sơ y tế...</p> : loadError ? (
              <div role="alert">
                <p className="dr-danger">{loadError}</p>
                <button type="button" className="dr-btn dr-btn--soft" onClick={() => {
                  setLoading(true)
                  setLoadError('')
                  setRecordRetry((retry) => retry + 1)
                }}>Thử lại hồ sơ</button>
              </div>
            ) : (
              <div className="dr-record-clinical">
                <div>
                  <div className="dr-record-label dr-danger">Dị ứng cần lưu ý</div>
                  <p className="dr-record-clinical-value dr-record-allergy">{savedRecord?.allergies || 'Chưa ghi nhận'}</p>
                </div>
                <div>
                  <div className="dr-record-label">Các chẩn đoán trước đây</div>
                  <p className="dr-record-clinical-value">{savedRecord?.pastDiagnoses || 'Chưa ghi nhận'}</p>
                </div>
              </div>
            )}
            {!editingRecord && error && <p role="alert" className="dr-danger">{error}</p>}
            {success && <p role="status" className="dr-msg--ok">{success}</p>}
          </div>
        </section>

        {latestCompleted && (latestCompleted.findings?.trim() || latestCompleted.diagnosis?.trim()) && (
          <section className="dr-record-section" aria-labelledby="mr-exam-heading">
            <div className="dr-record-section-head">
              <h2 id="mr-exam-heading">Khám bệnh</h2>
              <span className="dr-record-meta">Bác sĩ khám: {latestCompleted.doctorName}</span>
            </div>
            <div className="dr-record-body"><dl className="dr-record-exam-facts">
              {latestCompleted.findings?.trim() && <><dt>Khám lâm sàng</dt><dd>{latestCompleted.findings}</dd></>}
              {latestCompleted.diagnosis?.trim() && <><dt>Chẩn đoán</dt><dd><strong>{latestCompleted.diagnosis}</strong></dd></>}
            </dl></div>
          </section>
        )}

        <section className="dr-record-section" aria-labelledby="mr-vitals-heading">
          <div className="dr-record-section-head">
            <h2 id="mr-vitals-heading">Chỉ số</h2>
            {latestVitals && <span className="dr-record-meta">Đo lúc: {measuredAtLabel}</span>}
          </div>
          <div className="dr-record-body">
            <div className="dr-record-vitals">
              <div className="dr-record-vital">
                <div className="dr-record-label"><IconPulse size={18} /> Nhịp tim – HR</div>
                <div className="dr-record-vital-value"><strong>{latestVitals?.heartRate ?? '—'}</strong><span>lần/phút</span></div>
              </div>
              <div className="dr-record-vital">
                <div className="dr-record-label">SpO₂</div>
                <div className="dr-record-vital-value"><strong>{latestVitals?.spo2 != null ? latestVitals.spo2.toLocaleString('vi-VN') : '—'}</strong><span>%</span></div>
              </div>
            </div>
            <p className={vitalsError ? 'dr-record-vitals-status dr-danger' : 'dr-record-vitals-status dr-muted'} role={vitalsError ? 'alert' : undefined}>{vitalsMessage}</p>
          </div>
        </section>

        {latestCompleted && (latestCompleted.conclusion?.trim() || latestCompleted.advice?.trim() || latestCompleted.suggestedReexamDate) && (
          <section className="dr-record-section" aria-labelledby="mr-treatment-heading">
            <div className="dr-record-section-head"><h2 id="mr-treatment-heading">Hướng điều trị và các chế độ tiếp theo</h2></div>
            <div className="dr-record-body"><dl className="dr-record-exam-facts">
              {latestCompleted.conclusion?.trim() && <><dt>Kết luận và hướng điều trị</dt><dd>{latestCompleted.conclusion}</dd></>}
              {latestCompleted.advice?.trim() && <><dt>Lời dặn bệnh nhân</dt><dd>{latestCompleted.advice}</dd></>}
              {latestCompleted.suggestedReexamDate && <><dt>Ngày tái khám đề nghị</dt><dd><strong>{formatIsoDate(latestCompleted.suggestedReexamDate)}</strong></dd></>}
            </dl></div>
          </section>
        )}

        <section className="dr-record-section" aria-labelledby="mr-conditions-heading">
          <div className="dr-record-section-head">
            <h2 id="mr-conditions-heading">Bệnh mạn tính <span className="dr-record-count">({conditions.length})</span></h2>
            <button type="button" className="dr-btn dr-btn--soft" disabled={!canEdit || busy} onClick={openAddConditionModal}>
              + Thêm bệnh
            </button>
          </div>
          <div className="dr-record-conditions">
            {loading ? <p className="dr-muted">Đang tải bệnh mạn tính...</p> : loadError ? <p className="dr-muted">Không tải được dữ liệu bệnh mạn tính.</p> : visibleConditions.map((condition) => (
              <div className="dr-record-condition" key={condition.conditionId}>
                <div className="dr-record-condition-head">
                  <div className="dr-record-condition-main">
                    <h3>{condition.conditionName}</h3>
                    <div className="dr-record-condition-tags">
                      <Chip tone={condition.status === 'Active' ? 'blue' : 'green'}>{condition.status === 'Active' ? 'Đang theo dõi' : 'Đã ổn định'}</Chip>
                      <Chip tone={severityTone(condition.severity)}>{condition.severity ? `Mức độ: ${conditionSeverityLabel(condition.severity)}` : 'Chưa rõ mức độ'}</Chip>
                    </div>
                  </div>
                  <button type="button" className="dr-btn dr-btn--soft dr-btn--sm"
                    disabled={!canEdit || busy} onClick={() => openEditConditionModal(condition)}
                    aria-label={`Sửa bệnh ${condition.conditionName}`}>Sửa</button>
                </div>
                <p className="dr-record-condition-date">Chẩn đoán: {formatIsoDate(condition.diagnosedDate) ?? 'Chưa rõ'}</p>
                <p className="dr-record-condition-note">{condition.notes?.trim() || 'Chưa có ghi chú'}</p>
              </div>
            ))}
            {!loading && !loadError && conditions.length === 0 && <p className="dr-muted">Chưa có bệnh mạn tính nào.</p>}
          </div>
          {conditions.length > CONDITION_PAGE_SIZE && (
            <div className="dr-pagination">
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
        </section>
      </article>

      {editingRecord && (
        <dialog ref={recordDialog} className="dr-modal dr-record-modal" aria-labelledby="record-modal-title"
          onCancel={(event) => { event.preventDefault(); handleCancelEdit() }}>
          <form className="dr-record-edit-form" onSubmit={handleSaveRecord} noValidate>
            <div className="dr-modal__head">
              <h3 id="record-modal-title">Cập nhật hồ sơ</h3>
              <button type="button" className="dr-modal__close" disabled={busy}
                onClick={handleCancelEdit} aria-label="Đóng">✕</button>
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-allergies">Dị ứng</label>
              <textarea id="mr-allergies" className="dr-textarea" value={allergies} rows={2} maxLength={2000}
                disabled={busy} onChange={(e) => setAllergies(e.target.value)} placeholder="VD: Penicillin" />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-past">Các chẩn đoán trước đây</label>
              <textarea id="mr-past" className="dr-textarea" value={pastDiagnoses} rows={3} maxLength={2000}
                disabled={busy} onChange={(e) => setPastDiagnoses(e.target.value)}
                placeholder="Nhập các chẩn đoán trước đây" />
            </div>
            {error && <p role="alert" className="dr-danger">{error}</p>}
            <div className="dr-record-actions">
              <button type="button" className="dr-btn dr-btn--soft" disabled={busy} onClick={handleCancelEdit}>Hủy</button>
              <button type="submit" className="dr-btn" disabled={busy || !canEdit}>
                <IconCheck size={16} /> {savingRecord ? 'Đang lưu...' : 'Lưu hồ sơ'}
              </button>
            </div>
          </form>
        </dialog>
      )}

      {showConditionModal && (
        <dialog ref={conditionDialog} className="dr-modal dr-record-modal" aria-labelledby="condition-modal-title"
          onCancel={(event) => { event.preventDefault(); closeConditionModal() }}>
          <form className="dr-record-modal-form" onSubmit={handleSaveCondition} noValidate>
            <div className="dr-modal__head">
              <h3 id="condition-modal-title">{editingCondition ? 'Cập nhật bệnh mạn tính' : 'Thêm bệnh mạn tính'}</h3>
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
        </dialog>
      )}
    </div>
  )
}

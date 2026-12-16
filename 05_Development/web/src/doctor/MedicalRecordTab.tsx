import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { fetchMedicalRecord, openMedicalRecordPdf, updateMedicalRecord } from '../api/doctor/medicalRecord'
import { fetchPrescriptions } from '../api/doctor/prescription'
import { errorMessage } from '../i18n/errors'
import type { MedicalRecord, PatientProfile, Prescription } from '../types/clinical'
import { IconCheck } from './DoctorUi'
import { getMedicalRecordErrorMessage } from './clinicalErrors'
import { MedicalRecordForm } from './MedicalRecordForm'
import { patientAge } from './patientOverview'

interface Props {
  patientId: string
  profile: PatientProfile | null
  profileLoading: boolean
  profileError: string
  onRetryProfile: () => void
}

function dateLabel(date: string) {
  return date.slice(0, 10).split('-').reverse().join('/')
}

/** Remount drafts and pending-request guards when the patient changes. */
export default function MedicalRecordTab(props: Props) {
  return <MedicalRecordContent key={props.patientId} {...props} />
}

function MedicalRecordContent({ patientId, profile, profileLoading, profileError, onRetryProfile }: Props) {
  const [record, setRecord] = useState<MedicalRecord | null>(null)
  const [loading, setLoading] = useState(true)
  const [loadError, setLoadError] = useState('')
  const [recordRetry, setRecordRetry] = useState(0)
  const [editing, setEditing] = useState(false)
  const [allergies, setAllergies] = useState('')
  const [pastDiagnoses, setPastDiagnoses] = useState('')
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState('')
  const [success, setSuccess] = useState('')
  const [openingPdf, setOpeningPdf] = useState(false)
  const [pdfError, setPdfError] = useState('')
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
  const [medicineLoading, setMedicineLoading] = useState(false)
  const [medicineError, setMedicineError] = useState('')
  const [medicineRetry, setMedicineRetry] = useState(0)
  const [identityNow] = useState(() => new Date())
  const dialogRef = useRef<HTMLDialogElement>(null)
  const mounted = useRef(true)
  const savePending = useRef(false)
  const currentProfile = profile?.patientId === Number(patientId) ? profile : null
  const recordReady = !loading && !loadError && record !== null
  const canEdit = recordReady && !profileLoading && !profileError && currentProfile !== null
  const visit = record?.latestCompletedVisit ?? null
  const appointmentId = visit?.appointmentId

  useEffect(() => {
    mounted.current = true
    return () => { mounted.current = false }
  }, [])

  useEffect(() => {
    let active = true
    fetchMedicalRecord(patientId)
      .then(data => {
        if (!active) return
        setRecord(data)
        setAllergies(data.allergies ?? '')
        setPastDiagnoses(data.pastDiagnoses ?? '')
      })
      .catch(error => {
        if (active) setLoadError(getMedicalRecordErrorMessage(error) ?? errorMessage(error))
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [patientId, recordRetry])

  useEffect(() => {
    let active = true
    setPrescriptions([])
    setMedicineError('')
    setMedicineLoading(appointmentId != null)
    if (appointmentId == null) return
    fetchPrescriptions(patientId)
      .then(data => {
        if (!active) return
        setPrescriptions(data.filter(p => p.patientId === Number(patientId) && p.appointmentId === appointmentId)
          .map(p => ({ ...p, items: p.items.filter(item => item.current !== false) })))
      })
      .catch(error => {
        if (active) setMedicineError(errorMessage(error))
      })
      .finally(() => { if (active) setMedicineLoading(false) })
    return () => { active = false }
  }, [patientId, appointmentId, medicineRetry])

  useEffect(() => {
    if (!editing) return
    const dialog = dialogRef.current
    const opener = document.activeElement
    dialog?.showModal()
    return () => {
      dialog?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [editing])

  function cancelEdit() {
    if (savePending.current) return
    setAllergies(record?.allergies ?? '')
    setPastDiagnoses(record?.pastDiagnoses ?? '')
    setSaveError('')
    setEditing(false)
  }

  async function saveHistory(event: FormEvent) {
    event.preventDefault()
    if (!canEdit || savePending.current) return
    const cleanAllergies = allergies.trim() || null
    const cleanPast = pastDiagnoses.trim() || null
    let validation = ''
    if (!cleanAllergies && !cleanPast && record?.weightKg == null) validation = 'Vui lòng nhập ít nhất một thông tin hồ sơ y tế.'
    else if (cleanAllergies && cleanAllergies.length > 2000) validation = 'Dị ứng không được vượt quá 2000 ký tự.'
    else if (cleanAllergies && !/\p{L}/u.test(cleanAllergies)) validation = 'Dị ứng phải chứa chữ cái hợp lệ.'
    else if (cleanPast && cleanPast.length > 2000) validation = 'Các chẩn đoán trước đây không được vượt quá 2000 ký tự.'
    else if (cleanPast && !/\p{L}/u.test(cleanPast)) validation = 'Các chẩn đoán trước đây phải chứa chữ cái hợp lệ.'
    setSaveError(validation)
    if (validation) return
    savePending.current = true
    setSaving(true)
    setSuccess('')
    try {
      const updated = await updateMedicalRecord(patientId, {
        bloodType: record?.bloodType ?? null, heightCm: record?.heightCm ?? null, weightKg: record?.weightKg ?? null,
        allergies: cleanAllergies, pastDiagnoses: cleanPast,
      })
      if (!mounted.current) return
      setRecord(updated)
      setAllergies(updated.allergies ?? '')
      setPastDiagnoses(updated.pastDiagnoses ?? '')
      setEditing(false)
      setSuccess('Đã lưu tiền sử và dị ứng.')
    } catch (error) {
      if (mounted.current) setSaveError(getMedicalRecordErrorMessage(error) ?? errorMessage(error))
    } finally {
      savePending.current = false
      if (mounted.current) setSaving(false)
    }
  }

  async function openPdf() {
    if (!recordReady || openingPdf) return
    setOpeningPdf(true)
    setPdfError('')
    try { await openMedicalRecordPdf(patientId) }
    catch (error) { if (mounted.current) setPdfError(getMedicalRecordErrorMessage(error) ?? errorMessage(error)) }
    finally { if (mounted.current) setOpeningPdf(false) }
  }

  return <div className="dr-record-page">
    <header className="dr-record-toolbar" aria-label="Thao tác hồ sơ">
      <div className="dr-record-toolbar-row">
        {visit && <div className="dr-record-visit">
          <span className="dr-record-visit-label">Lần khám gần nhất</span>
          <p><strong>{dateLabel(visit.scheduledStart)}</strong> · {visit.doctorName}{visit.specialty && ` · ${visit.specialty}`}</p>
        </div>}
        <div className="dr-actions dr-record-actions">
          <button type="button" className="dr-btn" disabled={!recordReady || openingPdf} onClick={openPdf}>{openingPdf ? 'Đang mở...' : 'Xem / In PDF'}</button>
        </div>
      </div>
      {pdfError && <p role="alert" className="dr-danger">{pdfError}</p>}
      {success && <p role="status" className="dr-msg--ok">{success}</p>}
    </header>
    {loading ? <div className="dr-card dr-section" role="status">Đang tải hồ sơ y tế...</div>
      : loadError ? <div className="dr-card dr-section" role="alert">
        <p className="dr-danger">{loadError}</p>
        <button className="dr-btn dr-btn--soft" type="button" onClick={() => { setLoading(true); setLoadError(''); setRecordRetry(value => value + 1) }}>Thử lại hồ sơ</button>
      </div> : <>
        {profileLoading ? <div className="dr-card dr-section" role="status">Đang tải thông tin hành chính...</div>
          : (profileError || !currentProfile) && <div className="dr-card dr-section" role="alert"><p className="dr-danger">{profileError || 'Không tải được thông tin hành chính.'}</p><button className="dr-btn dr-btn--soft" type="button" onClick={onRetryProfile}>Thử lại thông tin hành chính</button></div>}
        {(medicineLoading || medicineError) && <div className="dr-card dr-section" role={medicineError ? 'alert' : 'status'}>
          <p className={medicineError ? 'dr-danger' : 'dr-muted'}>{medicineError ? `Không tải được thuốc đã kê. ${medicineError}` : 'Đang tải thuốc đã kê trong lần khám...'}</p>
          {medicineError && <button className="dr-btn dr-btn--soft" type="button" onClick={() => setMedicineRetry(value => value + 1)}>Thử lại thuốc đã kê</button>}
        </div>}
        <MedicalRecordForm profile={currentProfile} record={record} visit={visit} age={patientAge(currentProfile?.dateOfBirth, identityNow)} prescriptions={prescriptions}
          historyEditDisabled={!canEdit || saving} onEditHistory={() => { setEditing(true); setSaveError(''); setSuccess('') }} />
      </>}
    {editing && <dialog ref={dialogRef} className="dr-modal dr-record-modal" aria-labelledby="record-modal-title" onCancel={event => { event.preventDefault(); cancelEdit() }}>
      <form className="dr-record-edit-form" onSubmit={saveHistory} noValidate>
        <div className="dr-modal__head"><h3 id="record-modal-title">Cập nhật tiền sử và dị ứng</h3><button type="button" className="dr-modal__close" disabled={saving} onClick={cancelEdit} aria-label="Đóng">✕</button></div>
        <div className="dr-field"><label className="dr-label" htmlFor="mr-allergies">Dị ứng</label><textarea id="mr-allergies" className="dr-textarea" value={allergies} maxLength={2000} disabled={saving} onChange={event => setAllergies(event.target.value)} /></div>
        <div className="dr-field"><label className="dr-label" htmlFor="mr-past">Các chẩn đoán trước đây</label><textarea id="mr-past" className="dr-textarea" value={pastDiagnoses} maxLength={2000} disabled={saving} onChange={event => setPastDiagnoses(event.target.value)} /></div>
        {saveError && <p role="alert" className="dr-danger">{saveError}</p>}
        <div className="dr-record-actions"><button type="button" className="dr-btn dr-btn--soft" disabled={saving} onClick={cancelEdit}>Hủy</button><button type="submit" className="dr-btn" disabled={saving || !canEdit}><IconCheck size={16} />{saving ? 'Đang lưu...' : 'Lưu hồ sơ'}</button></div>
      </form>
    </dialog>}
  </div>
}

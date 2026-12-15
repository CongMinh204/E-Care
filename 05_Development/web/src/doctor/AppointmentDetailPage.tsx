import { GENDER_LABEL, serviceName } from '../i18n/labels'
import { type RefObject, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { fetchCaregiverTaskTypes } from '../api/common/catalogs'
import { openVisitResultPdf } from '../api/common/visitResult'
import { ApiError } from '../api/client'
import {
  fetchMedicalRecord,
  fetchMyAppointment,
  patientNotPresent,
  saveCareNote,
  saveExam,
  startExam,
} from '../api/doctor/appointments'
import { Icon } from '../components/Icon'
import {
  clearDraft,
  loadDraft,
  MedicineList,
  medicineProblem,
  PrescriptionEditor,
  saveDraft,
  toRequest,
  type MedicineDraft,
} from './ExamPrescription'
import { ageOf, badgeLabel, badgeOf, dateOf, initials, timeOf } from '../components/appointment'
import '../css/appointment.css'
import { errorText } from '../i18n/errors'
import type {
  CaregiverTaskTypeOption,
  DoctorAppointmentDetail,
  ExamVitals,
  MedicalRecordSummary,
} from '../types/appointment'

type Tab = 'result' | 'note'

/**
 * An error message that scrolls itself into view each time it is shown (also when the same text is shown
 * again), so the doctor does not have to scroll up to the top of a long form to see it.
 */
function useScrolledError(): [string | null, (text: string | null) => void, RefObject<HTMLDivElement | null>] {
  const [shown, setShown] = useState<{ text: string } | null>(null)
  const ref = useRef<HTMLDivElement>(null)
  useEffect(() => {
    if (shown) ref.current?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }, [shown])
  // A new object each time, so the effect runs again for a repeated message.
  return [shown?.text ?? null, (text) => setShown(text === null ? null : { text }), ref]
}

/** Values allowed by CK_Patient_gender. */
const GENDERS = ['Male', 'Female', 'Other']

interface Loaded {
  id: number
  detail: DoctorAppointmentDetail | null
  error: unknown
}

/**
 * One appointment of the doctor, inside the patient's header card, with two tabs:
 * "Appointment result" (UC-26, mock-up DR_KetQuaKham) and "Note" (mock-up DR_GhiChu).
 */
export function AppointmentDetailPage() {
  const navigate = useNavigate()
  const params = useParams()
  const [searchParams, setSearchParams] = useSearchParams()
  const id = Number(params.appointmentId)
  const tab: Tab = searchParams.get('tab') === 'note' ? 'note' : 'result'
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const current = loaded?.id === id ? loaded : null

  useEffect(() => {
    let cancelled = false
    fetchMyAppointment(id)
      .then((detail) => {
        if (!cancelled) setLoaded({ id, detail, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoaded({ id, detail: null, error: err })
      })
    return () => {
      cancelled = true
    }
  }, [id])

  const update = (detail: DoctorAppointmentDetail) => setLoaded({ id, detail, error: null })

  // Opened from a patient's "Exam results" tab: go back there instead of to the appointment list.
  const fromPatient = searchParams.get('from') === 'patient'
  const patientOfPage = loaded?.id === id ? loaded.detail?.patientId : undefined
  const back = fromPatient ? (
    <button
      type="button"
      className="appt-back"
      onClick={() =>
        patientOfPage ? navigate(`/doctor/patients/${patientOfPage}?tab=exam`) : navigate(-1)
      }
    >
      ← Kết quả khám của bệnh nhân
    </button>
  ) : (
    <button type="button" className="appt-back" onClick={() => navigate('/doctor/appointments')}>
      ← Lịch khám
    </button>
  )

  if (current === null) return <>{back}<div className="appt-message">Đang tải…</div></>
  if (!current.detail) {
    return (
      <>
        {back}
        <div className="appt-message error">{errorText(current.error)}</div>
      </>
    )
  }
  const a = current.detail
  const gender = GENDERS.includes(a.gender) ? GENDER_LABEL[a.gender] : a.gender

  return (
    <>
      {back}
      <div className="card appt-patient-head">
        <span className="appt-avatar large">{initials(a.patientName)}</span>
        <div>
          <div className="appt-patient-name">{a.patientName}</div>
          <div className="appt-muted">
            {a.patientCode} · {gender} · {ageOf(a.dateOfBirth)} tuổi · SĐT{' '}
            {a.patientPhone}
          </div>
        </div>
      </div>

      {!a.ownVisit && (
        <div className="appt-info appt-readonly">
          <Icon name="shield" size={18} />
          {`Ca khám của ${a.doctorName}. Bạn chỉ được xem, không sửa được.`}
        </div>
      )}

      <div className="appt-tabs" role="tablist">
        {(a.ownVisit ? (['result', 'note'] as Tab[]) : (['result'] as Tab[])).map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            className={tab === name ? 'appt-tab active' : 'appt-tab'}
            onClick={() =>
              setSearchParams(
                { ...(name === 'note' ? { tab: 'note' } : {}), ...(fromPatient ? { from: 'patient' } : {}) },
                { replace: true },
              )
            }
          >
            {name === 'note' ? 'Ghi chú' : 'Kết quả khám'}
          </button>
        ))}
      </div>

      {tab === 'result' || !a.ownVisit ? <ResultTab appointment={a} onSaved={update} /> : <NoteTab appointment={a} onSaved={update} />}
    </>
  )
}

/** The completed exam note of a visit: what the patient said, measurements, diagnosis, plan and medicines. */
function ResultFacts({ appointment: a }: { appointment: DoctorAppointmentDetail }) {
  const sections: { label: string; value: string | null }[] = [
    { label: 'Triệu chứng, bệnh sử', value: a.symptoms },
    { label: 'Sinh hiệu', value: vitalsText(a.vitals) },
    { label: 'Khám lâm sàng', value: a.findings },
    { label: 'Chẩn đoán', value: a.diagnosis },
    { label: 'Kết luận và hướng điều trị', value: a.conclusion },
    { label: 'Lời dặn bệnh nhân', value: a.advice },
    {
      label: 'Ngày tái khám đề nghị',
      value: a.suggestedReexamDate
        ? dateOf(a.suggestedReexamDate)
        : a.status === 'Completed'
          ? 'Không cần tái khám'
          : null,
    },
  ]
  return (
    <div className="appt-facts">
      {sections
        .filter((s) => s.value)
        .map((s) => (
          <div key={s.label}>
            <div className="appt-fact-label">{s.label}</div>
            <p className="appt-text">{s.value}</p>
          </div>
        ))}
      <div>
        <div className="appt-fact-label">Đơn thuốc</div>
        {a.medicines.length ? (
          <MedicineList medicines={a.medicines} />
        ) : (
          <p className="appt-text appt-muted">Không kê thuốc.</p>
        )}
      </div>
    </div>
  )
}

/** Opens the visit's "Kết quả khám bệnh" PDF in a new tab (to read, print or save). */
function ResultPdfButton({ appointmentId }: { appointmentId: number }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<unknown>(null)

  async function open() {
    setBusy(true)
    setError(null)
    try {
      await openVisitResultPdf(appointmentId)
    } catch (e) {
      setError(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <span className="appt-pdf">
      <button type="button" className="appt-action" disabled={busy} onClick={() => void open()}>
        <Icon name="file" /> {busy ? 'Đang mở…' : 'Xem / In PDF'}
      </button>
      {error !== null && <span className="appt-error">{errorText(error)}</span>}
    </span>
  )
}

/** A previous visit's result in a dialog in the middle of the screen (from the patient summary). */
function VisitResultDialog({ appointmentId, onClose }: { appointmentId: number; onClose: () => void }) {
  const [loaded, setLoaded] = useState<{ detail: DoctorAppointmentDetail | null; error: unknown } | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchMyAppointment(appointmentId)
      .then((detail) => !cancelled && setLoaded({ detail, error: null }))
      .catch((error: unknown) => !cancelled && setLoaded({ detail: null, error }))
    return () => {
      cancelled = true
    }
  }, [appointmentId])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && onClose()
    document.addEventListener('keydown', onKey)
    return () => document.removeEventListener('keydown', onKey)
  }, [onClose])

  const d = loaded?.detail
  // Rendered on <body>, so a card around it cannot clip or move the fixed overlay.
  return createPortal(
    <div className="appt-modal-backdrop" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <div className="appt-modal" role="dialog" aria-modal="true" aria-labelledby="visit-dialog-title">
        <div className="appt-modal-head">
          <div>
            <h3 id="visit-dialog-title">Kết quả khám</h3>
            {d && (
              <div className="appt-muted">
                {dateOf(d.start)} · {timeOf(d.start)} - {timeOf(d.end)} · BS. {d.doctorName}
              </div>
            )}
          </div>
          <div className="appt-modal-actions">
            {d && <ResultPdfButton appointmentId={d.appointmentId} />}
            <button type="button" className="appt-modal-close" aria-label="Đóng" onClick={onClose}>
              ×
            </button>
          </div>
        </div>
        <div className="appt-modal-body">
          {loaded === null && <div className="appt-muted">Đang tải…</div>}
          {loaded && !d && <div className="appt-error">{errorText(loaded.error)}</div>}
          {d && (
            <>
              {d.reason && (
                <div className="appt-modal-reason">
                  <div className="appt-fact-label">Lý do khám</div>
                  {d.reason}
                </div>
              )}
              <ResultFacts appointment={d} />
            </>
          )}
        </div>
      </div>
    </div>,
    document.body,
  )
}

interface TabProps {
  appointment: DoctorAppointmentDetail
  onSaved: (detail: DoctorAppointmentDetail) => void
}

/** A number input value: '' for an empty value. */
function numText(value: number | null | undefined): string {
  return value === null || value === undefined ? '' : String(value)
}

/** The number typed in, or null when the field is empty or not a number. */
function numOf(text: string): number | null {
  const value = Number(text.replace(',', '.'))
  return text.trim() === '' || Number.isNaN(value) ? null : value
}

type VitalField = 'systolicBp' | 'diastolicBp' | 'heartRate' | 'temperature' | 'spo2'
const VITAL_FIELDS: { field: VitalField; label: string; unit: string; step?: string }[] = [
  { field: 'systolicBp', label: 'HA tâm thu', unit: 'mmHg' },
  { field: 'diastolicBp', label: 'HA tâm trương', unit: 'mmHg' },
  { field: 'heartRate', label: 'Mạch', unit: 'bpm' },
  { field: 'temperature', label: 'Nhiệt độ', unit: '°C', step: '0.1' },
  { field: 'spo2', label: 'SpO2', unit: '%', step: '0.1' },
]

/** "BP 150/95 mmHg · HR 88 · 36.8 °C · SpO2 97 %" for the read-only view. */
function vitalsText(v: ExamVitals | null): string | null {
  if (!v) return null
  const parts = [
    v.systolicBp !== null || v.diastolicBp !== null
      ? `Huyết áp ${v.systolicBp ?? '–'}/${v.diastolicBp ?? '–'} mmHg`
      : null,
    v.heartRate !== null ? `Mạch ${v.heartRate} bpm` : null,
    v.temperature !== null ? `Nhiệt độ ${v.temperature} °C` : null,
    v.spo2 !== null ? `SpO2 ${v.spo2} %` : null,
  ].filter(Boolean)
  return parts.length ? parts.join(' · ') : null
}

/**
 * UC-26 Record Appointment Result as one exam page (DR_KetQuaKham): the visit and a short patient summary on
 * the left, the exam note (SOAP) on the right. The doctor saves drafts while examining and completes the visit
 * at the end; only then the patient and family see the result.
 */
function ResultTab({ appointment: a, onSaved }: TabProps) {
  const [form, setForm] = useState(() => ({
    symptoms: a.symptoms ?? '',
    findings: a.findings ?? '',
    diagnosis: a.diagnosis ?? '',
    conclusion: a.conclusion ?? '',
    advice: a.advice ?? '',
    reexam: a.suggestedReexamDate ?? '',
  }))
  // Re-examination: must be chosen yes or no to complete the visit (a saved date means yes).
  const [reexamNeeded, setReexamNeeded] = useState<boolean | null>(a.suggestedReexamDate ? true : null)
  const [vitals, setVitals] = useState<Record<VitalField, string>>(() => ({
    systolicBp: numText(a.vitals?.systolicBp),
    diastolicBp: numText(a.vitals?.diastolicBp),
    heartRate: numText(a.vitals?.heartRate),
    temperature: numText(a.vitals?.temperature),
    spo2: numText(a.vitals?.spo2),
  }))
  const [saving, setSaving] = useState(false)
  const [error, setError, errorRef] = useScrolledError()
  const [savedAt, setSavedAt] = useState<string | null>(null)
  const [justCompleted, setJustCompleted] = useState(false)
  const [skipped, setSkipped] = useState(false)
  // Prescription rows: kept in this browser until the visit is completed.
  const [medicines, setMedicinesState] = useState<MedicineDraft[]>(() => loadDraft(a.appointmentId))
  const setMedicines = (next: MedicineDraft[]) => {
    setMedicinesState(next)
    saveDraft(a.appointmentId, next)
  }
  const badge = badgeOf(a.status, a.checkInTime, a.examStartedAt)

  const set = (field: keyof typeof form) => (e: { target: { value: string } }) =>
    setForm((prev) => ({ ...prev, [field]: e.target.value }))

  const callIn = async () => {
    setSaving(true)
    setError(null)
    try {
      onSaved(await startExam(a.appointmentId))
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  /** The called patient did not come in: the visit goes back to the end of the waiting queue. */
  const notPresent = async () => {
    if (!window.confirm('Bệnh nhân không vào phòng khám? Lượt khám trở về hàng chờ, xếp cuối hàng với số thứ tự mới (phiếu nháp được giữ). Sau đó bạn có thể gọi người tiếp theo.')) return
    setSaving(true)
    setError(null)
    try {
      onSaved(await patientNotPresent(a.appointmentId))
      setSkipped(true)
      setSavedAt(null)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  const save = async (complete: boolean) => {
    if (complete) {
      if (!form.diagnosis.trim() || !form.conclusion.trim()) {
        setError('Cần nhập chẩn đoán và kết luận để hoàn tất buổi khám.')
        return
      }
      if (reexamNeeded === null) {
        setError('Chọn bệnh nhân có cần tái khám hay không để hoàn tất buổi khám.')
        return
      }
      if (reexamNeeded && !form.reexam) {
        setError('Chọn ngày tái khám.')
        return
      }
      const problem = medicineProblem(medicines)
      if (problem) {
        setError(problem)
        return
      }
      const confirmText = medicines.length
        ? `Hoàn tất buổi khám? Kết quả sẽ được gửi cho bệnh nhân, người nhà và không sửa được nữa.\n${`Đơn thuốc gồm ${String(medicines.length)} thuốc sẽ được tạo cùng lịch uống thuốc của bệnh nhân.`}`
        : 'Hoàn tất buổi khám? Kết quả sẽ được gửi cho bệnh nhân, người nhà và không sửa được nữa.'
      if (!window.confirm(confirmText)) return
    }
    setSaving(true)
    setError(null)
    try {
      const updated = await saveExam(a.appointmentId, {
        symptoms: form.symptoms,
        findings: form.findings,
        diagnosis: form.diagnosis,
        conclusion: form.conclusion,
        advice: form.advice,
        suggestedReexamDate: reexamNeeded === false ? null : form.reexam || null,
        reexamNeeded,
        vitals: {
          systolicBp: numOf(vitals.systolicBp),
          diastolicBp: numOf(vitals.diastolicBp),
          heartRate: numOf(vitals.heartRate),
          temperature: numOf(vitals.temperature),
          spo2: numOf(vitals.spo2),
        },
        complete,
        medicines: complete ? medicines.map(toRequest) : [],
      })
      if (complete) {
        clearDraft(a.appointmentId)
        setMedicinesState([])
      }
      onSaved(updated)
      const time = new Date()
      setSavedAt(`${String(time.getHours()).padStart(2, '0')}:${String(time.getMinutes()).padStart(2, '0')}`)
      setJustCompleted(complete)
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  let right
  if (a.status === 'Completed') {
    right = (
      <div className="card">
        {justCompleted && <div className="appt-success">Đã hoàn tất buổi khám.</div>}
        <h2 className="appt-card-title">
          Kết quả khám
          <ResultPdfButton appointmentId={a.appointmentId} />
        </h2>
        <ResultFacts appointment={a} />
      </div>
    )
  } else if (a.status === 'Cancelled' || a.status === 'NoShow') {
    right = <div className="card appt-message">{a.status === 'NoShow' ? 'Bệnh nhân không đến buổi khám này.' : 'Lịch khám này đã bị hủy.'}</div>
  } else if (!a.ownVisit) {
    // Another doctor's visit that is not completed: its draft is not shown.
    right = <div className="card appt-message">{`Chưa có kết quả. Kết quả sẽ hiện khi ${a.doctorName} hoàn tất khám.`}</div>
  } else if (!a.checkInTime) {
    right = (
      <div className="card">
        <div className="appt-info">
          <Icon name="alert" size={18} />
          Bệnh nhân chưa check-in. Nhân viên trung tâm check-in khi bệnh nhân đến, sau đó bạn mới nhập được kết quả.
        </div>
      </div>
    )
  } else if (!a.examStartedAt) {
    right = (
      <div className="card">
        <h2 className="appt-card-title">{`Bệnh nhân đang chờ · Số ${String(a.queueNumber ?? '–')}`}</h2>
        {skipped && <div className="appt-success">Đã chuyển bệnh nhân về cuối hàng chờ. Khi bệnh nhân quay lại, bấm "Gọi vào khám" để khám tiếp.</div>}
        {error && (
          <div ref={errorRef} className="appt-error" role="alert">
            {error}
          </div>
        )}
        <div className="appt-info">
          <Icon name="clipboard" size={18} />
          Bệnh nhân đã check-in và đang chờ ở sảnh. Bấm "Gọi vào khám" khi bạn sẵn sàng.
        </div>
        <div className="appt-buttons">
          <button type="button" className="btn-primary" disabled={saving} onClick={callIn}>
            Gọi vào khám
          </button>
        </div>
      </div>
    )
  } else {
    right = (
      <div className="card">
        <h2 className="appt-card-title">
          Phiếu khám
          {savedAt && <span className="appt-muted appt-saved-at">{`Đã lưu nháp lúc ${savedAt}`}</span>}
        </h2>
        {error && (
          <div ref={errorRef} className="appt-error" role="alert">
            {error}
          </div>
        )}
        <div className="appt-form">
          <div className="appt-soap-head">S · Bệnh nhân kể</div>
          <label>
            Triệu chứng, bệnh sử
            <textarea
              value={form.symptoms}
              placeholder="Triệu chứng hiện tại, thời gian xuất hiện, thuốc đang dùng…"
              maxLength={8000}
              onChange={set('symptoms')}
            />
          </label>
          <div className="appt-soap-head">O · Khám thực thể</div>
          <div className="appt-vitals">
            {VITAL_FIELDS.map((v) => (
              <label key={v.field}>
                {v.label}
                <div className="appt-vital-input">
                  <input
                    type="number"
                    inputMode="decimal"
                    step={v.step ?? '1'}
                    value={vitals[v.field]}
                    onChange={(e) => setVitals((prev) => ({ ...prev, [v.field]: e.target.value }))}
                  />
                  <span>{v.unit}</span>
                </div>
              </label>
            ))}
          </div>
          <label>
            Khám lâm sàng
            <textarea
              value={form.findings}
              placeholder="Kết quả thăm khám: tim, phổi, bụng, thần kinh…"
              maxLength={8000}
              onChange={set('findings')}
            />
          </label>
          <div className="appt-soap-head">A · Chẩn đoán</div>
          <label>
            Chẩn đoán *
            <input
              type="text"
              value={form.diagnosis}
              placeholder="Ví dụ: Tăng huyết áp độ 1"
              maxLength={1000}
              onChange={set('diagnosis')}
            />
          </label>
          <div className="appt-soap-head">P · Hướng xử trí</div>
          <label>
            Kết luận và hướng điều trị *
            <textarea
              value={form.conclusion}
              placeholder="Hướng điều trị, thuốc, xét nghiệm cần làm…"
              maxLength={4000}
              onChange={set('conclusion')}
            />
          </label>
          <label>
            Lời dặn bệnh nhân
            <textarea
              value={form.advice}
              placeholder="Chế độ ăn, sinh hoạt, khi nào cần quay lại ngay…"
              maxLength={4000}
              onChange={set('advice')}
            />
          </label>
          <fieldset className="appt-choice">
            <legend>
              Bệnh nhân có cần tái khám không? <span className="appt-required">*</span>
            </legend>
            <label>
              <input
                type="radio"
                name="reexam"
                checked={reexamNeeded === true}
                onChange={() => setReexamNeeded(true)}
              />
              Có, hẹn ngày tái khám
            </label>
            <label>
              <input
                type="radio"
                name="reexam"
                checked={reexamNeeded === false}
                onChange={() => setReexamNeeded(false)}
              />
              Không cần tái khám
            </label>
            {reexamNeeded && (
              <label className="appt-choice-date">
                Ngày tái khám đề nghị
                <input
                  type="date"
                  value={form.reexam}
                  min={nextDayOf(a.start)}
                  onChange={set('reexam')}
                />
                <span className="appt-muted">Hệ thống nhắc bệnh nhân và người thân đặt lịch trước 7 ngày và trước 1 ngày.</span>
              </label>
            )}
          </fieldset>
          <PrescriptionEditor
            appointmentId={a.appointmentId}
            medicines={medicines}
            onChange={setMedicines}
            disabled={saving}
          />
          <div className="appt-info">
            <Icon name="shield" size={18} />
            Lưu nháp thì bệnh nhân và người nhà chưa thấy. Hoàn tất khám thì kết quả được gửi cho họ và không sửa được nữa.
          </div>
          <div className="appt-buttons">
            <button type="button" className="btn-secondary" disabled={saving} onClick={notPresent}>
              Bệnh nhân không có mặt
            </button>
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => save(false)}>
              {saving ? 'Đang lưu…' : 'Lưu nháp'}
            </button>
            <button type="button" className="btn-primary" disabled={saving} onClick={() => save(true)}>
              Hoàn tất khám
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="appt-columns">
      <div className="appt-side">
        <div className="card">
          <h2 className="appt-card-title">
            Buổi khám
            <span className={`appt-badge ${badge}`}>{badgeLabel(badge)}</span>
          </h2>
          <div className="appt-facts">
            {!a.ownVisit && (
              <div>
                <div className="appt-fact-label">Bác sĩ khám</div>
                {a.doctorName}
              </div>
            )}
            <div>
              <div className="appt-fact-label">Thời gian</div>
              {dateOf(a.start)} · {timeOf(a.start)} - {timeOf(a.end)}
            </div>
            <div>
              <div className="appt-fact-label">Check-in</div>
              {a.checkInTime ? (
                <span className="appt-checkin-time">
                  Đã check-in {timeOf(a.checkInTime)}
                  {a.queueNumber !== null && ` · Số TT ${a.queueNumber}`}
                </span>
              ) : (
                <span className="appt-muted">Chưa check-in</span>
              )}
            </div>
            <div className="appt-reason-block">
              <div className="appt-fact-label">Lý do khám</div>
              {a.reason ?? <span className="appt-muted">Bệnh nhân không ghi lý do</span>}
            </div>
          </div>
        </div>
        <PatientSummary patientId={a.patientId} appointmentId={a.appointmentId} />
      </div>
      {right}
    </div>
  )
}

/** Short read-only summary of the medical record (UC-14) to look at while examining. */
function PatientSummary({ patientId, appointmentId }: { patientId: number; appointmentId: number }) {
  const navigate = useNavigate()
  const [openVisit, setOpenVisit] = useState<number | null>(null)
  const [loaded, setLoaded] = useState<{ id: number; record: MedicalRecordSummary | null; error: unknown } | null>(null)
  const current = loaded?.id === patientId ? loaded : null

  useEffect(() => {
    let cancelled = false
    fetchMedicalRecord(patientId)
      .then((record) => {
        if (!cancelled) setLoaded({ id: patientId, record, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoaded({ id: patientId, record: null, error: err })
      })
    return () => {
      cancelled = true
    }
  }, [patientId])

  let body
  if (current === null) {
    body = <div className="appt-muted">Đang tải…</div>
  } else if (!current.record) {
    const notFound = current.error instanceof ApiError && current.error.code === 'NOT_FOUND'
    body = <div className="appt-muted">{notFound ? 'Chưa có hồ sơ bệnh án.' : errorText(current.error)}</div>
  } else {
    const r = current.record
    const conditions = r.chronicConditions.filter((c) => c.status === 'Active')
    const visits = r.appointments
      .filter((v) => v.status === 'Completed' && v.appointmentId !== appointmentId)
      .slice(0, 3)
    body = (
      <div className="appt-facts">
        <div>
          <div className="appt-fact-label">Dị ứng</div>
          {r.allergies ? <span className="appt-allergy">{r.allergies}</span> : <span className="appt-muted">Không có</span>}
        </div>
        <div>
          <div className="appt-fact-label">Bệnh mạn tính</div>
          {conditions.length ? (
            conditions.map((c) => (
              <div key={c.conditionId}>
                {c.conditionName}
                {c.severity && <span className="appt-muted"> · {c.severity}</span>}
              </div>
            ))
          ) : (
            <span className="appt-muted">Không có</span>
          )}
        </div>
        {(r.bloodType || r.heightCm || r.weightKg) && (
          <div>
            <div className="appt-fact-label">Chỉ số cơ thể</div>
            {[r.bloodType && `Nhóm máu ${r.bloodType}`, r.heightCm && `${r.heightCm} cm`, r.weightKg && `${r.weightKg} kg`]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
        {r.pastDiagnoses && (
          <div>
            <div className="appt-fact-label">Tiền sử</div>
            <p className="appt-text">{r.pastDiagnoses}</p>
          </div>
        )}
        <div>
          <div className="appt-fact-label">Lần khám trước</div>
          {visits.length ? (
            visits.map((v) => (
              <button
                key={v.appointmentId}
                type="button"
                className="appt-prev-visit"
                title="Xem chi tiết"
                onClick={() => setOpenVisit(v.appointmentId)}
              >
                <div className="appt-muted">
                  {dateOf(v.scheduledStart)} · BS. {v.doctorName}
                </div>
                <div>{v.conclusion}</div>
                <span className="appt-prev-more">Xem chi tiết ›</span>
              </button>
            ))
          ) : (
            <span className="appt-muted">Không có</span>
          )}
          <button
            type="button"
            className="appt-link"
            onClick={() => navigate(`/doctor/patients/${patientId}?tab=exam`)}
          >
            Xem tất cả kết quả khám ›
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="card">
      <h2 className="appt-card-title">Tóm tắt bệnh nhân</h2>
      {body}
      {openVisit !== null && <VisitResultDialog appointmentId={openVisit} onClose={() => setOpenVisit(null)} />}
    </div>
  )
}

const FREQUENCIES: string[] = [
  '1 tháng một lần',
  '3 tháng một lần',
  '6 tháng một lần',
  '1 năm một lần',
  'Khi có triệu chứng bất thường',
]

/** The doctor's care note and proposed caregiver services (DR_GhiChu, UC-62). Only a note: nothing is booked. */
function NoteTab({ appointment: a, onSaved }: TabProps) {
  const [frequency, setFrequency] = useState<string | ''>('')
  const [reexamMonth, setReexamMonth] = useState(a.suggestedReexamDate?.slice(0, 7) ?? '')
  const [extra, setExtra] = useState('')
  const [services, setServices] = useState<Set<number>>(new Set())
  const [reason, setReason] = useState('')
  const [types, setTypes] = useState<CaregiverTaskTypeOption[] | null>(null)
  const [typesError, setTypesError] = useState<unknown>(null)
  const [typesAttempt, setTypesAttempt] = useState(0)
  const [saving, setSaving] = useState(false)
  const [error, setError, errorRef] = useScrolledError()
  const [saved, setSaved] = useState(false)
  const completed = a.status === 'Completed'

  useEffect(() => {
    if (!completed) return
    let cancelled = false
    fetchCaregiverTaskTypes()
      .then((list) => {
        if (!cancelled) {
          setTypes(list)
          setTypesError(null)
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setTypes([])
          setTypesError(err)
        }
      })
    return () => {
      cancelled = true
    }
  }, [completed, typesAttempt])

  if (!completed) {
    return (
      <div className="card">
        <div className="appt-info">
          <Icon name="alert" size={18} />
          Ghi chú được nhập sau khi lưu kết quả khám.
        </div>
      </div>
    )
  }

  const toggleService = (serviceId: number) =>
    setServices((prev) => {
      const next = new Set(prev)
      if (next.has(serviceId)) next.delete(serviceId)
      else next.add(serviceId)
      return next
    })

  const handleSave = async () => {
    // The table keeps one text column for the note: every part is written as a labelled line.
    const serviceNames = (types ?? []).filter((s) => services.has(s.id)).map((s) => serviceName(s.taskName))
    const lines = [
      frequency && `Tần suất khám đề nghị: ${frequency}`,
      extra.trim() && `Ghi chú thêm: ${extra.trim()}`,
      serviceNames.length > 0 && `Đề xuất dịch vụ chăm sóc: ${serviceNames.join(', ')}`,
      reason.trim() && `Lý do đề xuất: ${reason.trim()}`,
    ].filter(Boolean)
    if (lines.length === 0) {
      setError('Vui lòng nhập ít nhất một nội dung ghi chú.')
      return
    }
    setSaving(true)
    setError(null)
    setSaved(false)
    try {
      const reexam = reexamMonth ? `${reexamMonth}-01` : null
      onSaved(await saveCareNote(a.appointmentId, lines.join('\n'), reexam))
      setSaved(true)
      setFrequency('')
      setExtra('')
      setServices(new Set())
      setReason('')
    } catch (err) {
      setError(errorText(err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {a.frequencyNote && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h2 className="appt-card-title">Ghi chú đã lưu</h2>
          <p className="appt-text">{a.frequencyNote}</p>
          {a.suggestedReexamDate && (
            <p className="appt-text">
              Gợi ý ngày tái khám: {dateOf(a.suggestedReexamDate).slice(3)}
            </p>
          )}
          <div className="appt-muted" style={{ marginTop: 8 }}>
            Lưu ghi chú mới sẽ thay thế ghi chú đã lưu.
          </div>
        </div>
      )}
      {saved && <div className="appt-success">Đã lưu ghi chú.</div>}
      {error && (
          <div ref={errorRef} className="appt-error" role="alert">
            {error}
          </div>
        )}
      <div className="appt-columns">
        <div className="card">
          <h2 className="appt-card-title">Ghi chú chăm sóc của bác sĩ</h2>
          <div className="appt-form">
            <div className="appt-info">
              <Icon name="shield" size={18} />
              Đây chỉ là ghi chú lưu trong hồ sơ bệnh nhân. Hệ thống không tự đặt lịch. Bệnh nhân và người nhà tự đặt lịch như bình thường.
            </div>
            <label>
              Tần suất khám đề nghị
              <select value={frequency} onChange={(e) => setFrequency(e.target.value as string | '')}>
                <option value="">Chọn tần suất</option>
                {FREQUENCIES.map((key) => (
                  <option key={key} value={key}>
                    {key}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Gợi ý ngày tái khám
              <input type="month" value={reexamMonth} onChange={(e) => setReexamMonth(e.target.value)} />
            </label>
            <label>
              Ghi chú thêm
              <textarea
                value={extra}
                placeholder="Lời dặn cho bệnh nhân và người nhà"
                maxLength={1500}
                onChange={(e) => setExtra(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="card">
          <h2 className="appt-card-title">Đề xuất dịch vụ chăm sóc</h2>
          <div className="appt-form">
            <div className="appt-info">
              <Icon name="heart" size={18} />
              Đề xuất hiển thị cho bệnh nhân và người nhà. Chỉ để tham khảo, hệ thống không tự đặt dịch vụ.
            </div>
            {typesError !== null ? (
              <div className="appt-error">
                Không tải được danh mục dịch vụ chăm sóc: {errorText(typesError)}{' '}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setTypes(null)
                    setTypesError(null)
                    setTypesAttempt((n) => n + 1)
                  }}
                >
                  Thử lại
                </button>
              </div>
            ) : types === null ? (
              <div className="appt-muted">Đang tải…</div>
            ) : types.length === 0 ? (
              <div className="appt-muted">Danh mục dịch vụ chưa có dịch vụ nào đang hoạt động.</div>
            ) : (
              types.map((s) => (
                <label key={s.id} className="appt-check">
                  <input type="checkbox" checked={services.has(s.id)} onChange={() => toggleService(s.id)} />
                  {serviceName(s.taskName)}
                </label>
              ))
            )}
            <label>
              Lý do đề xuất
              <textarea value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
            </label>
            <div className="appt-buttons">
              <button type="button" className="btn-primary" disabled={saving} onClick={handleSave}>
                {saving ? 'Đang lưu…' : 'Lưu ghi chú'}
              </button>
            </div>
          </div>
        </div>
      </div>
    </>
  )
}

/** yyyy-MM-dd of the day after a visit (the earliest re-examination date). */
function nextDayOf(dateTime: string): string {
  const d = new Date(dateTime.slice(0, 10) + 'T00:00:00')
  d.setDate(d.getDate() + 1)
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

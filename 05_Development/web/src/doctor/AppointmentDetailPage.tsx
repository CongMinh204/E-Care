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
import { ageOf, badgeKey, badgeOf, dateOf, initials, timeOf } from '../components/appointment'
import '../css/appointment.css'
import { errorText, useI18n } from '../i18n/context'
import { vi, type MessageKey } from '../i18n/vi'
import type {
  CaregiverTaskTypeOption,
  DoctorAppointmentDetail,
  ExamVitals,
  MedicalRecordSummary,
} from '../types/appointment'

/** Vietnamese/English name of a caregiver service; a name without a translation is shown as stored. */
function serviceName(t: (key: MessageKey) => string, name: string): string {
  const key = `service.${name}`
  return key in vi ? t(key as MessageKey) : name
}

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
type Gender = 'Male' | 'Female' | 'Other'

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
  const { t } = useI18n()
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
      ← {t('appt.backToResults')}
    </button>
  ) : (
    <button type="button" className="appt-back" onClick={() => navigate('/doctor/appointments')}>
      ← {t('appt.back')}
    </button>
  )

  if (current === null) return <>{back}<div className="appt-message">{t('common.loading')}</div></>
  if (!current.detail) {
    return (
      <>
        {back}
        <div className="appt-message error">{errorText(t, current.error)}</div>
      </>
    )
  }
  const a = current.detail
  const gender = GENDERS.includes(a.gender) ? t(`appt.gender.${a.gender as Gender}`) : a.gender

  return (
    <>
      {back}
      <div className="card appt-patient-head">
        <span className="appt-avatar large">{initials(a.patientName)}</span>
        <div>
          <div className="appt-patient-name">{a.patientName}</div>
          <div className="appt-muted">
            {a.patientCode} · {gender} · {ageOf(a.dateOfBirth)} {t('appt.age')} · {t('appt.patientPhone')}{' '}
            {a.patientPhone}
          </div>
        </div>
      </div>

      {!a.ownVisit && (
        <div className="appt-info appt-readonly">
          <Icon name="shield" size={18} />
          {t('exam.readOnly').replace('{doctor}', a.doctorName)}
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
            {t(name === 'note' ? 'appt.tab.note' : 'appt.tab.result')}
          </button>
        ))}
      </div>

      {tab === 'result' || !a.ownVisit ? <ResultTab appointment={a} onSaved={update} /> : <NoteTab appointment={a} onSaved={update} />}
    </>
  )
}

/** The completed exam note of a visit: what the patient said, measurements, diagnosis, plan and medicines. */
function ResultFacts({ appointment: a }: { appointment: DoctorAppointmentDetail }) {
  const { t } = useI18n()
  const sections: { label: MessageKey; value: string | null }[] = [
    { label: 'exam.symptoms', value: a.symptoms },
    { label: 'exam.vitals', value: vitalsText(t, a.vitals) },
    { label: 'exam.findings', value: a.findings },
    { label: 'exam.diagnosis', value: a.diagnosis },
    { label: 'exam.conclusion', value: a.conclusion },
    { label: 'exam.advice', value: a.advice },
    {
      label: 'exam.reexam',
      value: a.suggestedReexamDate
        ? dateOf(a.suggestedReexamDate)
        : a.status === 'Completed'
          ? t('exam.reexamNone')
          : null,
    },
  ]
  return (
    <div className="appt-facts">
      {sections
        .filter((s) => s.value)
        .map((s) => (
          <div key={s.label}>
            <div className="appt-fact-label">{t(s.label)}</div>
            <p className="appt-text">{s.value}</p>
          </div>
        ))}
      <div>
        <div className="appt-fact-label">{t('rx.title')}</div>
        {a.medicines.length ? (
          <MedicineList medicines={a.medicines} />
        ) : (
          <p className="appt-text appt-muted">{t('rx.none')}</p>
        )}
      </div>
    </div>
  )
}

/** Opens the visit's "Kết quả khám bệnh" PDF in a new tab (to read, print or save). */
function ResultPdfButton({ appointmentId }: { appointmentId: number }) {
  const { t } = useI18n()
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
        <Icon name="file" /> {busy ? t('result.pdfOpening') : t('result.pdf')}
      </button>
      {error !== null && <span className="appt-error">{errorText(t, error)}</span>}
    </span>
  )
}

/** A previous visit's result in a dialog in the middle of the screen (from the patient summary). */
function VisitResultDialog({ appointmentId, onClose }: { appointmentId: number; onClose: () => void }) {
  const { t } = useI18n()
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
            <h3 id="visit-dialog-title">{t('result.viewTitle')}</h3>
            {d && (
              <div className="appt-muted">
                {dateOf(d.start)} · {timeOf(d.start)} - {timeOf(d.end)} · {t('role.doctorPrefix')} {d.doctorName}
              </div>
            )}
          </div>
          <div className="appt-modal-actions">
            {d && <ResultPdfButton appointmentId={d.appointmentId} />}
            <button type="button" className="appt-modal-close" aria-label={t('common.close')} onClick={onClose}>
              ×
            </button>
          </div>
        </div>
        <div className="appt-modal-body">
          {loaded === null && <div className="appt-muted">{t('common.loading')}</div>}
          {loaded && !d && <div className="appt-error">{errorText(t, loaded.error)}</div>}
          {d && (
            <>
              {d.reason && (
                <div className="appt-modal-reason">
                  <div className="appt-fact-label">{t('appt.reason')}</div>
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
const VITAL_FIELDS: { field: VitalField; label: MessageKey; unit: string; step?: string }[] = [
  { field: 'systolicBp', label: 'exam.vital.systolic', unit: 'mmHg' },
  { field: 'diastolicBp', label: 'exam.vital.diastolic', unit: 'mmHg' },
  { field: 'heartRate', label: 'exam.vital.heartRate', unit: 'bpm' },
  { field: 'temperature', label: 'exam.vital.temperature', unit: '°C', step: '0.1' },
  { field: 'spo2', label: 'exam.vital.spo2', unit: '%', step: '0.1' },
]

/** "BP 150/95 mmHg · HR 88 · 36.8 °C · SpO2 97 %" for the read-only view. */
function vitalsText(t: (key: MessageKey) => string, v: ExamVitals | null): string | null {
  if (!v) return null
  const parts = [
    v.systolicBp !== null || v.diastolicBp !== null
      ? `${t('exam.vital.bp')} ${v.systolicBp ?? '–'}/${v.diastolicBp ?? '–'} mmHg`
      : null,
    v.heartRate !== null ? `${t('exam.vital.heartRate')} ${v.heartRate} bpm` : null,
    v.temperature !== null ? `${t('exam.vital.temperature')} ${v.temperature} °C` : null,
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
  const { t } = useI18n()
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
      setError(errorText(t, err))
    } finally {
      setSaving(false)
    }
  }

  /** The called patient did not come in: the visit goes back to the end of the waiting queue. */
  const notPresent = async () => {
    if (!window.confirm(t('exam.notPresentConfirm'))) return
    setSaving(true)
    setError(null)
    try {
      onSaved(await patientNotPresent(a.appointmentId))
      setSkipped(true)
      setSavedAt(null)
    } catch (err) {
      setError(errorText(t, err))
    } finally {
      setSaving(false)
    }
  }

  const save = async (complete: boolean) => {
    if (complete) {
      if (!form.diagnosis.trim() || !form.conclusion.trim()) {
        setError(t('exam.required'))
        return
      }
      if (reexamNeeded === null) {
        setError(t('exam.reexamChoiceRequired'))
        return
      }
      if (reexamNeeded && !form.reexam) {
        setError(t('exam.reexamDateRequired'))
        return
      }
      const problem = medicineProblem(medicines)
      if (problem) {
        setError(t(problem))
        return
      }
      const confirmText = medicines.length
        ? `${t('exam.confirm')}\n${t('rx.confirm').replace('{n}', String(medicines.length))}`
        : t('exam.confirm')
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
      setError(errorText(t, err))
    } finally {
      setSaving(false)
    }
  }

  let right
  if (a.status === 'Completed') {
    right = (
      <div className="card">
        {justCompleted && <div className="appt-success">{t('exam.completed')}</div>}
        <h2 className="appt-card-title">
          {t('result.viewTitle')}
          <ResultPdfButton appointmentId={a.appointmentId} />
        </h2>
        <ResultFacts appointment={a} />
      </div>
    )
  } else if (a.status === 'Cancelled' || a.status === 'NoShow') {
    right = <div className="card appt-message">{t(a.status === 'NoShow' ? 'exam.noShow' : 'result.cancelled')}</div>
  } else if (!a.ownVisit) {
    // Another doctor's visit that is not completed: its draft is not shown.
    right = <div className="card appt-message">{t('exam.otherPending').replace('{doctor}', a.doctorName)}</div>
  } else if (!a.checkInTime) {
    right = (
      <div className="card">
        <div className="appt-info">
          <Icon name="alert" size={18} />
          {t('result.waitCheckIn')}
        </div>
      </div>
    )
  } else if (!a.examStartedAt) {
    right = (
      <div className="card">
        <h2 className="appt-card-title">{t('exam.waitingTitle').replace('{n}', String(a.queueNumber ?? '–'))}</h2>
        {skipped && <div className="appt-success">{t('exam.notPresentDone')}</div>}
        {error && (
          <div ref={errorRef} className="appt-error" role="alert">
            {error}
          </div>
        )}
        <div className="appt-info">
          <Icon name="clipboard" size={18} />
          {t('exam.waitingText')}
        </div>
        <div className="appt-buttons">
          <button type="button" className="btn-primary" disabled={saving} onClick={callIn}>
            {t('queue.callIn')}
          </button>
        </div>
      </div>
    )
  } else {
    right = (
      <div className="card">
        <h2 className="appt-card-title">
          {t('exam.title')}
          {savedAt && <span className="appt-muted appt-saved-at">{t('exam.draftSavedAt').replace('{t}', savedAt)}</span>}
        </h2>
        {error && (
          <div ref={errorRef} className="appt-error" role="alert">
            {error}
          </div>
        )}
        <div className="appt-form">
          <div className="appt-soap-head">S · {t('exam.section.subjective')}</div>
          <label>
            {t('exam.symptoms')}
            <textarea
              value={form.symptoms}
              placeholder={t('exam.symptomsPlaceholder')}
              maxLength={8000}
              onChange={set('symptoms')}
            />
          </label>
          <div className="appt-soap-head">O · {t('exam.section.objective')}</div>
          <div className="appt-vitals">
            {VITAL_FIELDS.map((v) => (
              <label key={v.field}>
                {t(v.label)}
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
            {t('exam.findings')}
            <textarea
              value={form.findings}
              placeholder={t('exam.findingsPlaceholder')}
              maxLength={8000}
              onChange={set('findings')}
            />
          </label>
          <div className="appt-soap-head">A · {t('exam.section.assessment')}</div>
          <label>
            {t('exam.diagnosis')} *
            <input
              type="text"
              value={form.diagnosis}
              placeholder={t('exam.diagnosisPlaceholder')}
              maxLength={1000}
              onChange={set('diagnosis')}
            />
          </label>
          <div className="appt-soap-head">P · {t('exam.section.plan')}</div>
          <label>
            {t('exam.conclusion')} *
            <textarea
              value={form.conclusion}
              placeholder={t('exam.conclusionPlaceholder')}
              maxLength={4000}
              onChange={set('conclusion')}
            />
          </label>
          <label>
            {t('exam.advice')}
            <textarea
              value={form.advice}
              placeholder={t('exam.advicePlaceholder')}
              maxLength={4000}
              onChange={set('advice')}
            />
          </label>
          <fieldset className="appt-choice">
            <legend>
              {t('exam.reexamQuestion')} <span className="appt-required">*</span>
            </legend>
            <label>
              <input
                type="radio"
                name="reexam"
                checked={reexamNeeded === true}
                onChange={() => setReexamNeeded(true)}
              />
              {t('exam.reexamYes')}
            </label>
            <label>
              <input
                type="radio"
                name="reexam"
                checked={reexamNeeded === false}
                onChange={() => setReexamNeeded(false)}
              />
              {t('exam.reexamNo')}
            </label>
            {reexamNeeded && (
              <label className="appt-choice-date">
                {t('exam.reexam')}
                <input
                  type="date"
                  value={form.reexam}
                  min={nextDayOf(a.start)}
                  onChange={set('reexam')}
                />
                <span className="appt-muted">{t('exam.reexamHint')}</span>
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
            {t('exam.hint')}
          </div>
          <div className="appt-buttons">
            <button type="button" className="btn-secondary" disabled={saving} onClick={notPresent}>
              {t('exam.notPresent')}
            </button>
            <button type="button" className="btn-secondary" disabled={saving} onClick={() => save(false)}>
              {t(saving ? 'result.saving' : 'exam.saveDraft')}
            </button>
            <button type="button" className="btn-primary" disabled={saving} onClick={() => save(true)}>
              {t('exam.complete')}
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
            {t('appt.visit.title')}
            <span className={`appt-badge ${badge}`}>{t(badgeKey(badge))}</span>
          </h2>
          <div className="appt-facts">
            {!a.ownVisit && (
              <div>
                <div className="appt-fact-label">{t('appt.visit.doctor')}</div>
                {a.doctorName}
              </div>
            )}
            <div>
              <div className="appt-fact-label">{t('appt.visit.time')}</div>
              {dateOf(a.start)} · {timeOf(a.start)} - {timeOf(a.end)}
            </div>
            <div>
              <div className="appt-fact-label">{t('appt.visit.checkIn')}</div>
              {a.checkInTime ? (
                <span className="appt-checkin-time">
                  {t('appt.visit.checkedInAt')} {timeOf(a.checkInTime)}
                  {a.queueNumber !== null && ` · ${t('checkIn.col.queue')} ${a.queueNumber}`}
                </span>
              ) : (
                <span className="appt-muted">{t('appt.notCheckedIn')}</span>
              )}
            </div>
            <div className="appt-reason-block">
              <div className="appt-fact-label">{t('appt.reason')}</div>
              {a.reason ?? <span className="appt-muted">{t('appt.noReason')}</span>}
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
  const { t } = useI18n()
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
    body = <div className="appt-muted">{t('common.loading')}</div>
  } else if (!current.record) {
    const notFound = current.error instanceof ApiError && current.error.code === 'NOT_FOUND'
    body = <div className="appt-muted">{notFound ? t('exam.summary.noRecord') : errorText(t, current.error)}</div>
  } else {
    const r = current.record
    const conditions = r.chronicConditions.filter((c) => c.status === 'Active')
    const visits = r.appointments
      .filter((v) => v.status === 'Completed' && v.appointmentId !== appointmentId)
      .slice(0, 3)
    body = (
      <div className="appt-facts">
        <div>
          <div className="appt-fact-label">{t('exam.summary.allergies')}</div>
          {r.allergies ? <span className="appt-allergy">{r.allergies}</span> : <span className="appt-muted">{t('exam.summary.none')}</span>}
        </div>
        <div>
          <div className="appt-fact-label">{t('exam.summary.conditions')}</div>
          {conditions.length ? (
            conditions.map((c) => (
              <div key={c.conditionId}>
                {c.conditionName}
                {c.severity && <span className="appt-muted"> · {c.severity}</span>}
              </div>
            ))
          ) : (
            <span className="appt-muted">{t('exam.summary.none')}</span>
          )}
        </div>
        {(r.bloodType || r.heightCm || r.weightKg) && (
          <div>
            <div className="appt-fact-label">{t('exam.summary.body')}</div>
            {[r.bloodType && `${t('exam.summary.blood')} ${r.bloodType}`, r.heightCm && `${r.heightCm} cm`, r.weightKg && `${r.weightKg} kg`]
              .filter(Boolean)
              .join(' · ')}
          </div>
        )}
        {r.pastDiagnoses && (
          <div>
            <div className="appt-fact-label">{t('exam.summary.history')}</div>
            <p className="appt-text">{r.pastDiagnoses}</p>
          </div>
        )}
        <div>
          <div className="appt-fact-label">{t('exam.summary.visits')}</div>
          {visits.length ? (
            visits.map((v) => (
              <button
                key={v.appointmentId}
                type="button"
                className="appt-prev-visit"
                title={t('exam.summary.openVisit')}
                onClick={() => setOpenVisit(v.appointmentId)}
              >
                <div className="appt-muted">
                  {dateOf(v.scheduledStart)} · {t('role.doctorPrefix')} {v.doctorName}
                </div>
                <div>{v.conclusion}</div>
                <span className="appt-prev-more">{t('exam.summary.openVisit')} ›</span>
              </button>
            ))
          ) : (
            <span className="appt-muted">{t('exam.summary.none')}</span>
          )}
          <button
            type="button"
            className="appt-link"
            onClick={() => navigate(`/doctor/patients/${patientId}?tab=exam`)}
          >
            {t('exam.summary.allResults')} ›
          </button>
        </div>
      </div>
    )
  }

  return (
    <div className="card">
      <h2 className="appt-card-title">{t('exam.summary.title')}</h2>
      {body}
      {openVisit !== null && <VisitResultDialog appointmentId={openVisit} onClose={() => setOpenVisit(null)} />}
    </div>
  )
}

const FREQUENCIES: MessageKey[] = [
  'note.frequency.1m',
  'note.frequency.3m',
  'note.frequency.6m',
  'note.frequency.12m',
  'note.frequency.asNeeded',
]

/** The doctor's care note and proposed caregiver services (DR_GhiChu, UC-62). Only a note: nothing is booked. */
function NoteTab({ appointment: a, onSaved }: TabProps) {
  const { t } = useI18n()
  const [frequency, setFrequency] = useState<MessageKey | ''>('')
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
          {t('note.afterResult')}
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
    const serviceNames = (types ?? []).filter((s) => services.has(s.id)).map((s) => serviceName(t, s.taskName))
    const lines = [
      frequency && `${t('note.frequency')}: ${t(frequency)}`,
      extra.trim() && `${t('note.extra')}: ${extra.trim()}`,
      serviceNames.length > 0 && `${t('note.services')}: ${serviceNames.join(', ')}`,
      reason.trim() && `${t('note.reason')}: ${reason.trim()}`,
    ].filter(Boolean)
    if (lines.length === 0) {
      setError(t('note.required'))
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
      setError(errorText(t, err))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      {a.frequencyNote && (
        <div className="card" style={{ marginBottom: 20 }}>
          <h2 className="appt-card-title">{t('note.current')}</h2>
          <p className="appt-text">{a.frequencyNote}</p>
          {a.suggestedReexamDate && (
            <p className="appt-text">
              {t('note.reexam')}: {dateOf(a.suggestedReexamDate).slice(3)}
            </p>
          )}
          <div className="appt-muted" style={{ marginTop: 8 }}>
            {t('note.replaceHint')}
          </div>
        </div>
      )}
      {saved && <div className="appt-success">{t('note.saved')}</div>}
      {error && (
          <div ref={errorRef} className="appt-error" role="alert">
            {error}
          </div>
        )}
      <div className="appt-columns">
        <div className="card">
          <h2 className="appt-card-title">{t('note.title')}</h2>
          <div className="appt-form">
            <div className="appt-info">
              <Icon name="shield" size={18} />
              {t('note.info')}
            </div>
            <label>
              {t('note.frequency')}
              <select value={frequency} onChange={(e) => setFrequency(e.target.value as MessageKey | '')}>
                <option value="">{t('note.frequency.none')}</option>
                {FREQUENCIES.map((key) => (
                  <option key={key} value={key}>
                    {t(key)}
                  </option>
                ))}
              </select>
            </label>
            <label>
              {t('note.reexam')}
              <input type="month" value={reexamMonth} onChange={(e) => setReexamMonth(e.target.value)} />
            </label>
            <label>
              {t('note.extra')}
              <textarea
                value={extra}
                placeholder={t('note.extraPlaceholder')}
                maxLength={1500}
                onChange={(e) => setExtra(e.target.value)}
              />
            </label>
          </div>
        </div>
        <div className="card">
          <h2 className="appt-card-title">{t('note.services')}</h2>
          <div className="appt-form">
            <div className="appt-info">
              <Icon name="heart" size={18} />
              {t('note.servicesInfo')}
            </div>
            {typesError !== null ? (
              <div className="appt-error">
                {t('note.servicesError')}: {errorText(t, typesError)}{' '}
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setTypes(null)
                    setTypesError(null)
                    setTypesAttempt((n) => n + 1)
                  }}
                >
                  {t('note.retry')}
                </button>
              </div>
            ) : types === null ? (
              <div className="appt-muted">{t('common.loading')}</div>
            ) : types.length === 0 ? (
              <div className="appt-muted">{t('note.servicesEmpty')}</div>
            ) : (
              types.map((s) => (
                <label key={s.id} className="appt-check">
                  <input type="checkbox" checked={services.has(s.id)} onChange={() => toggleService(s.id)} />
                  {serviceName(t, s.taskName)}
                </label>
              ))
            )}
            <label>
              {t('note.reason')}
              <textarea value={reason} maxLength={1000} onChange={(e) => setReason(e.target.value)} />
            </label>
            <div className="appt-buttons">
              <button type="button" className="btn-primary" disabled={saving} onClick={handleSave}>
                {t(saving ? 'result.saving' : 'note.save')}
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

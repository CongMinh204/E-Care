import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { fetchCaregiverTaskTypes } from '../api/common/catalogs'
import { fetchMyAppointment, recordResult, saveCareNote } from '../api/doctor/appointments'
import { Icon } from '../components/Icon'
import { ageOf, badgeKey, badgeOf, dateOf, initials, timeOf } from '../components/appointment'
import '../css/appointment.css'
import { errorText, useI18n } from '../i18n/context'
import { vi, type MessageKey } from '../i18n/vi'
import type { CaregiverTaskTypeOption, DoctorAppointmentDetail } from '../types/appointment'

/** Vietnamese/English name of a caregiver service; a name without a translation is shown as stored. */
function serviceName(t: (key: MessageKey) => string, name: string): string {
  const key = `service.${name}`
  return key in vi ? t(key as MessageKey) : name
}

type Tab = 'result' | 'note'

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

  const back = (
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

      <div className="appt-tabs" role="tablist">
        {(['result', 'note'] as Tab[]).map((name) => (
          <button
            key={name}
            type="button"
            role="tab"
            aria-selected={tab === name}
            className={tab === name ? 'appt-tab active' : 'appt-tab'}
            onClick={() => setSearchParams(name === 'note' ? { tab: 'note' } : {}, { replace: true })}
          >
            {t(name === 'note' ? 'appt.tab.note' : 'appt.tab.result')}
          </button>
        ))}
      </div>

      {tab === 'result' ? <ResultTab appointment={a} onSaved={update} /> : <NoteTab appointment={a} onSaved={update} />}
    </>
  )
}

interface TabProps {
  appointment: DoctorAppointmentDetail
  onSaved: (detail: DoctorAppointmentDetail) => void
}

/** UC-26 Record Appointment Result (DR_KetQuaKham). */
function ResultTab({ appointment: a, onSaved }: TabProps) {
  const { t } = useI18n()
  const [findings, setFindings] = useState('')
  const [measurements, setMeasurements] = useState('')
  const [conclusion, setConclusion] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)
  const badge = badgeOf(a.status, a.checkInTime)
  const canEnter = a.status === 'Booked' && a.checkInTime !== null

  const reset = () => {
    setFindings('')
    setMeasurements('')
    setConclusion('')
    setError(null)
  }

  const handleSave = async () => {
    if (!findings.trim() || !conclusion.trim()) {
      setError(t('result.required'))
      return
    }
    if (!window.confirm(t('result.confirm'))) return
    // The table has no column for measurements: they are kept in the findings text.
    const fullFindings = measurements.trim()
      ? `${findings.trim()}\n\n${t('result.measurementsLabel')}:\n${measurements.trim()}`
      : findings.trim()
    setSaving(true)
    setError(null)
    try {
      onSaved(await recordResult(a.appointmentId, fullFindings, conclusion.trim()))
      setSaved(true)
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
        {saved && <div className="appt-success">{t('result.saved')}</div>}
        <h2 className="appt-card-title">{t('result.viewTitle')}</h2>
        <div className="appt-facts">
          <div>
            <div className="appt-fact-label">{t('result.findings')}</div>
            <p className="appt-text">{a.findings}</p>
          </div>
          <div>
            <div className="appt-fact-label">{t('result.conclusion')}</div>
            <p className="appt-text">{a.conclusion}</p>
          </div>
        </div>
      </div>
    )
  } else if (a.status === 'Cancelled') {
    right = <div className="card appt-message">{t('result.cancelled')}</div>
  } else if (!canEnter) {
    right = (
      <div className="card">
        <div className="appt-info">
          <Icon name="alert" size={18} />
          {t('result.waitCheckIn')}
        </div>
      </div>
    )
  } else {
    right = (
      <div className="card">
        <h2 className="appt-card-title">{t('result.title')}</h2>
        {error && <div className="appt-error">{error}</div>}
        <div className="appt-form">
          <label>
            {t('result.findings')}
            <textarea
              value={findings}
              placeholder={t('result.findingsPlaceholder')}
              maxLength={6000}
              onChange={(e) => setFindings(e.target.value)}
            />
          </label>
          <label>
            {t('result.measurements')}
            <textarea
              value={measurements}
              placeholder={t('result.measurementsPlaceholder')}
              maxLength={1500}
              onChange={(e) => setMeasurements(e.target.value)}
            />
          </label>
          <label>
            {t('result.conclusion')}
            <textarea
              value={conclusion}
              placeholder={t('result.conclusionPlaceholder')}
              maxLength={4000}
              onChange={(e) => setConclusion(e.target.value)}
            />
          </label>
          <div className="appt-buttons">
            <button type="button" className="btn-secondary" disabled={saving} onClick={reset}>
              {t('result.cancel')}
            </button>
            <button type="button" className="btn-primary" disabled={saving} onClick={handleSave}>
              {t(saving ? 'result.saving' : 'result.save')}
            </button>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="appt-columns">
      <div className="card">
        <h2 className="appt-card-title">
          {t('appt.visit.title')}
          <span className={`appt-badge ${badge}`}>{t(badgeKey(badge))}</span>
        </h2>
        <div className="appt-facts">
          <div>
            <div className="appt-fact-label">{t('appt.visit.time')}</div>
            {dateOf(a.start)} · {timeOf(a.start)} - {timeOf(a.end)}
          </div>
          <div>
            <div className="appt-fact-label">{t('appt.visit.doctor')}</div>
            {t('role.doctorPrefix')} {a.doctorName}
          </div>
          <div>
            <div className="appt-fact-label">{t('appt.visit.checkIn')}</div>
            {a.checkInTime ? (
              <span className="appt-checkin-time">
                {t('appt.visit.checkedInAt')} {timeOf(a.checkInTime)}
              </span>
            ) : (
              <span className="appt-muted">{t('appt.notCheckedIn')}</span>
            )}
          </div>
          <div className="appt-info">
            <Icon name="file" size={18} />
            {t('appt.visit.hint')}
          </div>
        </div>
      </div>
      {right}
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
  const [error, setError] = useState<string | null>(null)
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
      {error && <div className="appt-error">{error}</div>}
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

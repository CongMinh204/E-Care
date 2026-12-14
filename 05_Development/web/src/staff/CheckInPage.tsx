import { useEffect, useState } from 'react'
import {
  cancelAppointmentByStaff,
  checkInAppointment,
  fetchCheckInDoctors,
  fetchTodayCheckIns,
  markNoShow,
  type CheckInDoctor,
} from '../api/staff/checkIns'
import { ApiError } from '../api/client'
import { Icon } from '../components/Icon'
import { PAGE_SIZE, Pagination } from '../components/Pagination'
import { fetchAssignableDoctors, type AssignableDoctor } from '../api/staff/doctorReports'
import { ResponsibleDoctorCell } from './ResponsibleDoctorCell'
import { dateOf, initials, minutesSince, timeOf } from '../components/appointment'
import { useDebouncedValue } from '../components/useDebouncedValue'
import '../css/appointment.css'
import { errorKey, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { AppointmentRow, CheckInList, VisitStage } from '../types/appointment'

function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'UNKNOWN'
}

/** Pill colour and label for the step of the visit a row is at. */
function statusOf(row: AppointmentRow): { tone: string; label: MessageKey } {
  if (row.status === 'Completed') return { tone: 'green', label: 'appt.status.Completed' }
  if (row.status === 'NoShow') return { tone: 'red', label: 'appt.status.NoShow' }
  if (row.status === 'Cancelled') return { tone: 'gray', label: 'appt.status.Cancelled' }
  if (row.examStartedAt) return { tone: 'amber', label: 'appt.status.InExam' }
  if (row.checkInTime) return { tone: 'purple', label: 'checkIn.tab.WAITING' }
  return { tone: 'blue', label: 'appt.status.Booked' }
}

/** Avatar colours of the mock-up; one patient always gets the same colour. */
const AVATAR_TONES = ['teal', 'blue', 'amber', 'purple']

/** Check-in is open the whole day of the appointment; the dialog warns about a patient this much early... */
const EARLY_WARN_MIN = 60
/** ...or this much late. The warning does not stop the check-in. */
const LATE_WARN_MIN = 15
/** A patient not arrived this many minutes after the start can be marked as not coming. */
const NO_SHOW_AFTER_MIN = 30

const STAGES: { stage: VisitStage; label: MessageKey; count: (list: CheckInList) => number }[] = [
  { stage: 'NOT_ARRIVED', label: 'checkIn.tab.NOT_ARRIVED', count: (l) => l.notArrived },
  { stage: 'WAITING', label: 'checkIn.tab.WAITING', count: (l) => l.waiting },
  { stage: 'IN_EXAM', label: 'checkIn.tab.IN_EXAM', count: (l) => l.inExam },
  { stage: 'COMPLETED', label: 'checkIn.tab.COMPLETED', count: (l) => l.completed },
  { stage: 'NO_SHOW', label: 'checkIn.tab.NO_SHOW', count: (l) => l.noShow },
]

/** What the open dialog does with the selected appointment. */
type DialogMode = 'checkIn' | 'cancel' | 'noShow'

interface Loaded {
  /** stage|doctor|search|page|reload the list belongs to. */
  key: string
  list: CheckInList
}

/** The current time, refreshed every 30 seconds (waiting times, late arrivals, when check-in opens). */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date())
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30_000)
    return () => window.clearInterval(timer)
  }, [])
  return now
}


/**
 * UC-65 Check In Patient (mock-up ST_CheckIn), one tab per step of the visit: not arrived, waiting, in exam,
 * done, no-show. The staff member verifies the patient's identity at the desk, then checks in today's booked
 * appointment at any time of that day; the back end saves check_in_time, places the patient in the doctor's queue
 * (on-time patients before early ones with a later appointment) and notifies the doctor. The dialog warns about
 * a patient who is much early or late. Search and paging are done by the back end; the search is sent once the user stops typing.
 */
export function CheckInPage() {
  const { t } = useI18n()
  const now = useNow()
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [stage, setStage] = useState<VisitStage>('NOT_ARRIVED')
  const [search, setSearch] = useState('')
  const [doctorId, setDoctorId] = useState<number | 'all'>('all')
  const [reload, setReload] = useState(0)
  const [doctors, setDoctors] = useState<CheckInDoctor[]>([])
  // Active doctors for the responsible-doctor list, once.
  const [assignable, setAssignable] = useState<AssignableDoctor[]>([])
  const [selected, setSelected] = useState<AppointmentRow | null>(null)
  const [verified, setVerified] = useState(false)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [mode, setMode] = useState<DialogMode>('checkIn')
  // Success message of the last action (with the queue number after a check-in).
  const [done, setDone] = useState<string | null>(null)
  const q = useDebouncedValue(search.trim())
  // The page belongs to one tab, doctor filter and search: a new one starts at page 0.
  const filter = `${stage}|${doctorId}|${q}`
  const [pageOf, setPageOf] = useState({ filter, page: 0 })
  const page = pageOf.filter === filter ? pageOf.page : 0
  const setPage = (next: number) => setPageOf({ filter, page: next })
  const key = `${filter}|${page}|${reload}`
  // While the next page or tab loads, the previous rows stay on screen (dimmed).
  const pending = loaded?.key !== key
  const list = loaded?.list ?? null

  // Doctor filter, once. A failure only leaves the filter with "All doctors".
  useEffect(() => {
    fetchCheckInDoctors()
      .then((items) => setDoctors([...items].sort((a, b) => a.fullName.localeCompare(b.fullName))))
      .catch(() => undefined)
    fetchAssignableDoctors()
      .then(setAssignable)
      .catch(() => undefined)
  }, [])

  useEffect(() => {
    let cancelled = false
    fetchTodayCheckIns(doctorId === 'all' ? null : doctorId, stage, { q, page, size: PAGE_SIZE })
      .then((data) => {
        if (cancelled) return
        // The list got shorter than the page: go to its last page.
        if (data.totalPages > 0 && page >= data.totalPages) {
          setPageOf({ filter, page: data.totalPages - 1 })
        } else {
          setLoadError(null)
          setLoaded({ key, list: data })
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(codeOf(err))
      })
    return () => {
      cancelled = true
    }
  }, [key, filter, stage, doctorId, q, page])

  const rows = list?.items ?? []

  const openDialog = (row: AppointmentRow, next: DialogMode) => {
    setActionError(null)
    setDone(null)
    setVerified(false)
    setMode(next)
    setSelected(row)
  }

  /** Runs the dialog's action; the list is reloaded so the row moves to its new tab. */
  const confirm = async () => {
    if (!selected) return
    setSaving(true)
    setActionError(null)
    try {
      if (mode === 'checkIn') {
        const updated = await checkInAppointment(selected.appointmentId)
        setDone(t('checkIn.done').replace('{n}', String(updated.queueNumber ?? '–')))
      } else if (mode === 'noShow') {
        await markNoShow(selected.appointmentId)
        setDone(t('checkIn.noShowDone'))
      } else {
        await cancelAppointmentByStaff(selected.appointmentId)
        setDone(t('checkIn.cancelDone'))
      }
      setSelected(null)
      setReload((n) => n + 1)
    } catch (err) {
      const code = codeOf(err)
      setActionError(code)
      // Changed by someone else meanwhile: reload so the row shows the real state.
      if (code === 'ALREADY_CHECKED_IN' || code === 'APPOINTMENT_NOT_OPEN') setReload((n) => n + 1)
    } finally {
      setSaving(false)
    }
  }

  /** "Trạng thái" column: a coloured pill for the step of the visit, then how long until, how late or how long waiting. */
  const statusCell = (row: AppointmentRow) => {
    const { tone, label } = statusOf(row)
    let detail = null
    if (row.status === 'Booked' && !row.checkInTime) {
      const late = minutesSince(row.start, now)
      detail =
        late > 0 ? (
          <span className="appt-late">{t('checkIn.lateBy').replace('{n}', String(late))}</span>
        ) : (
          <span className="appt-muted">{t('checkIn.dueIn').replace('{n}', String(-late))}</span>
        )
    } else if (row.status === 'Booked' && row.examStartedAt) {
      detail = (
        <span className="appt-muted">
          {t('checkIn.inExamSince')} {timeOf(row.examStartedAt)}
        </span>
      )
    } else if (row.status === 'Booked' && row.checkInTime) {
      const waited = Math.max(0, minutesSince(row.checkInTime, now))
      detail = <span className="appt-muted">{t('checkIn.waitingFor').replace('{n}', String(waited))}</span>
    }
    return (
      <div className="ci-cell-stack">
        <span className={`ci-pill ${tone}`}>
          <i />
          {t(label)}
        </span>
        {detail}
      </div>
    )
  }

  /** "Check-in" column: the check-in time, or the Check-in button with no-show and cancel. */
  const checkInCell = (row: AppointmentRow) => {
    const sinceStart = minutesSince(row.start, now)
    if (row.checkInTime) {
      const late = minutesSince(row.start, new Date(row.checkInTime))
      // Checked in but not in exam (e.g. called in and not present): may have left; Staff can close the visit.
      const canLeave = row.status === 'Booked' && !row.examStartedAt && sinceStart >= NO_SHOW_AFTER_MIN
      return (
        <div className="ci-cell-stack">
          <span className="ci-pill green">
            <i />
            {t('checkIn.checkedInPill').replace('{t}', timeOf(row.checkInTime))}
          </span>
          {late > NO_SHOW_AFTER_MIN && (
            <span className="appt-late">{t('checkIn.lateBy').replace('{n}', String(late))}</span>
          )}
          {canLeave && (
            <button type="button" className="ci-btn" onClick={() => openDialog(row, 'noShow')}>
              {t('checkIn.leftButton')}
            </button>
          )}
        </div>
      )
    }
    if (row.status !== 'Booked') return <span className="appt-muted">–</span>
    return (
      <div className="ci-actions">
        <button type="button" className="ci-checkin-btn" onClick={() => openDialog(row, 'checkIn')}>
          <Icon name="tick" size={18} />
          {t('checkIn.button')}
        </button>
        {sinceStart >= NO_SHOW_AFTER_MIN && (
          <button type="button" className="ci-btn" onClick={() => openDialog(row, 'noShow')}>
            {t('checkIn.noShowButton')}
          </button>
        )}
        <button type="button" className="ci-btn danger" onClick={() => openDialog(row, 'cancel')}>
          {t('checkIn.cancelButton')}
        </button>
      </div>
    )
  }

  /** Warning shown before checking in a patient who is much early or late (null when on time). */
  const arrivalWarning = (row: AppointmentRow): string | null => {
    const sinceStart = minutesSince(row.start, now)
    const key: MessageKey | null =
      -sinceStart > EARLY_WARN_MIN ? 'checkIn.warnEarly' : sinceStart > LATE_WARN_MIN ? 'checkIn.warnLate' : null
    if (!key) return null
    const gap = Math.abs(sinceStart)
    const hours = Math.floor(gap / 60)
    const duration =
      hours > 0
        ? t('checkIn.hoursMinutes').replace('{h}', String(hours)).replace('{m}', String(gap % 60))
        : t('checkIn.minutes').replace('{m}', String(gap))
    return t(key).replace('{d}', duration).replace('{t}', timeOf(row.start))
  }

  const showQueue = stage === 'WAITING' || stage === 'IN_EXAM' || stage === 'COMPLETED'

  const assigned = () => {
    setDone(t('checkIn.assigned'))
    setReload((n) => n + 1)
  }

  let body
  if (loadError) {
    body = <div className="appt-message error ci-message">{t(errorKey(loadError))}</div>
  } else if (list === null) {
    body = <div className="appt-message ci-message">{t('common.loading')}</div>
  } else if (rows.length === 0) {
    const empty: MessageKey = pending ? 'common.loading' : q ? 'appt.noMatch' : 'checkIn.emptyTab'
    body = <div className="appt-message ci-message">{t(empty)}</div>
  } else {
    body = (
      <table className="ci-table">
        <thead>
          <tr>
            {showQueue && <th>{t('checkIn.col.queue')}</th>}
            <th>{t('appt.col.time')}</th>
            <th>{t('appt.col.patient')}</th>
            <th>{t('checkIn.col.examDoctor')}</th>
            <th>{t('checkIn.col.responsible')}</th>
            <th>{t('appt.col.status')}</th>
            <th>{t('appt.col.checkIn')}</th>
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => (
            <tr
              key={row.appointmentId}
              className={row.responsibleDoctorId == null && row.checkInTime != null ? 'ci-needs-doctor' : undefined}
            >
              {showQueue && (
                <td>
                  <span className="appt-queue">{row.queueNumber ?? '–'}</span>
                </td>
              )}
              <td>{timeOf(row.start)}</td>
              <td>
                <div className="ci-person">
                  <span className={`ci-avatar ${AVATAR_TONES[row.patientId % AVATAR_TONES.length]}`}>
                    {initials(row.patientName)}
                  </span>
                  <div>
                    <div className="ci-person-name">{row.patientName}</div>
                    <div className="ci-person-sub">
                      {row.patientCode} · {row.patientPhone}
                    </div>
                    {row.reason && (
                      <div className="appt-reason" title={row.reason}>
                        {row.reason}
                      </div>
                    )}
                  </div>
                </div>
              </td>
              <td>
                {t('role.doctorPrefix')} {row.doctorName}
              </td>
              <td>
                <ResponsibleDoctorCell
                  key={`${row.appointmentId}-${row.responsibleDoctorId ?? 'none'}-${row.checkInTime ?? ''}`}
                  row={row}
                  doctors={assignable}
                  onAssigned={assigned}
                />
              </td>
              <td>{statusCell(row)}</td>
              <td>{checkInCell(row)}</td>
            </tr>
          ))}
        </tbody>
      </table>
    )
  }

  const checkedIn = list ? list.waiting + list.inExam + list.completed : null

  // A checked-in patient marked as NoShow has left before the exam.
  const left = mode === 'noShow' && selected?.checkInTime != null
  const dialogTitle: MessageKey =
    mode === 'cancel'
      ? 'checkIn.cancelTitle'
      : mode === 'noShow'
        ? left
          ? 'checkIn.leftTitle'
          : 'checkIn.noShowTitle'
        : 'checkIn.dialogTitle'
  const dialogText: MessageKey =
    mode === 'cancel'
      ? 'checkIn.cancelText'
      : mode === 'noShow'
        ? left
          ? 'checkIn.leftText'
          : 'checkIn.noShowText'
        : 'checkIn.dialogText'
  const confirmLabel: MessageKey =
    mode === 'cancel' ? 'checkIn.cancelConfirm' : mode === 'noShow' ? 'checkIn.noShowConfirm' : 'checkIn.confirm'

  return (
    <>
      <div className="ci-page">
        <div className="ci-stats">
          <div className="ci-stat">
            <span className="ci-stat-icon purple">
              <Icon name="calendar" size={26} />
            </span>
            <div>
              <div className="ci-stat-label">{t('checkIn.stat.today')}</div>
              <div className="ci-stat-value">{list?.total ?? '–'}</div>
              {list && <div className="ci-stat-sub purple">{dateOf(list.date)}</div>}
            </div>
          </div>
          <div className="ci-stat">
            <span className="ci-stat-icon green">
              <Icon name="tick" size={26} />
            </span>
            <div>
              <div className="ci-stat-label">{t('checkIn.stat.checkedIn')}</div>
              <div className="ci-stat-value">{checkedIn ?? '–'}</div>
            </div>
          </div>
          <div className="ci-stat">
            <span className="ci-stat-icon amber">
              <Icon name="clock" size={26} />
            </span>
            <div>
              <div className="ci-stat-label">{t('checkIn.stat.notArrived')}</div>
              <div className="ci-stat-value">{list?.notArrived ?? '–'}</div>
            </div>
          </div>
        </div>
        <div className="appt-tabs ci-tabs" role="tablist">
          {STAGES.map((s) => (
            <button
              key={s.stage}
              type="button"
              role="tab"
              aria-selected={stage === s.stage}
              className={stage === s.stage ? 'appt-tab active' : 'appt-tab'}
              onClick={() => setStage(s.stage)}
            >
              {t(s.label)} <span className="appt-tab-count">{list ? s.count(list) : '–'}</span>
            </button>
          ))}
        </div>
        {done && <div className="appt-success ci-flash">{done}</div>}
        {actionError && !selected && <div className="appt-error ci-flash">{t(errorKey(actionError))}</div>}
        <div className="ci-toolbar">
          <label className="ci-search">
            <Icon name="search" size={20} />
            <input
              type="search"
              value={search}
              placeholder={t('checkIn.search')}
              aria-label={t('checkIn.search')}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="ci-select">
            {t('appt.col.doctor')}
            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            >
              <option value="all">{t('checkIn.allDoctors')}</option>
              {doctors.map((doctor) => (
                <option key={doctor.doctorId} value={doctor.doctorId}>
                  {t('role.doctorPrefix')} {doctor.fullName}
                </option>
              ))}
            </select>
          </label>
        </div>
        <div className={pending ? 'ci-table-box pending' : 'ci-table-box'} aria-busy={pending}>
          {body}
        </div>
        {list && rows.length > 0 && (
          <Pagination
            page={list.page}
            pageCount={list.totalPages}
            total={list.totalItems}
            pageSize={list.size}
            onChange={setPage}
          />
        )}
        <div className="ci-note">{t('checkIn.footerAssign')}</div>
        <div className="ci-note">{t('checkIn.footer')}</div>
      </div>

      {selected && (
        <div className="appt-dialog-backdrop" role="presentation" onClick={() => !saving && setSelected(null)}>
          <div
            className="card appt-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="checkin-title"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 id="checkin-title">{t(dialogTitle)}</h2>
            <div className={mode === 'checkIn' ? 'appt-info' : 'appt-info danger'}>
              <Icon name={mode === 'checkIn' ? 'shield' : 'alert'} size={18} />
              {t(dialogText)}
            </div>
            <dl>
              <dt>{t('appt.col.patient')}</dt>
              <dd>{selected.patientName}</dd>
              <dt>{t('appt.patientCode')}</dt>
              <dd>{selected.patientCode}</dd>
              <dt>{t('appt.patientPhone')}</dt>
              <dd>{selected.patientPhone}</dd>
              <dt>{t('appt.col.time')}</dt>
              <dd>
                {timeOf(selected.start)} - {timeOf(selected.end)}
              </dd>
              <dt>{t('appt.col.doctor')}</dt>
              <dd>
                {t('role.doctorPrefix')} {selected.doctorName}
              </dd>
            </dl>
            {mode === 'checkIn' && arrivalWarning(selected) && (
              <div className="appt-info warning" role="alert">
                <Icon name="alert" size={18} />
                {arrivalWarning(selected)}
              </div>
            )}
            {mode === 'checkIn' && (
              <label className="appt-verify">
                <input type="checkbox" checked={verified} onChange={(e) => setVerified(e.target.checked)} />
                {t('checkIn.verified')}
              </label>
            )}
            {actionError && <div className="appt-error">{t(errorKey(actionError))}</div>}
            <div className="appt-buttons">
              <button type="button" className="btn-secondary" disabled={saving} onClick={() => setSelected(null)}>
                {t('checkIn.cancel')}
              </button>
              <button
                type="button"
                className={mode === 'checkIn' ? 'btn-primary' : 'btn-primary btn-danger'}
                disabled={saving || (mode === 'checkIn' && !verified)}
                onClick={confirm}
              >
                {t(confirmLabel)}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

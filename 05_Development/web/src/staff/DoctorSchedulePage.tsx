import { useEffect, useMemo, useState } from 'react'
import { ApiError } from '../api/client'
import { fetchDoctorWeek, fetchDoctors, saveDoctorWeek } from '../api/staff/doctorSchedules'
import { normalizeSearch, useHeaderSearch } from '../app/header-search'
import { Icon } from '../components/Icon'
import { WeekNav } from '../components/WeekNav'
import { WeekScheduleGrid } from '../components/WeekScheduleGrid'
import { appointmentCounts, cellKey, mondayOf, toIsoDate, weekRangeLabel } from '../components/week'
import { errorKey, useI18n } from '../i18n/context'
import type { DoctorOption, ShiftInput, ShiftType, WeekSchedule } from '../types/workSchedule'

function workingCells(week: WeekSchedule): Set<string> {
  return new Set(week.shifts.map((shift) => cellKey(shift.workDate, shift.shiftType)))
}

function sameCells(a: ReadonlySet<string>, b: ReadonlySet<string>): boolean {
  return a.size === b.size && [...a].every((key) => b.has(key))
}

function toShiftInputs(cells: ReadonlySet<string>): ShiftInput[] {
  return [...cells].map((key) => {
    const [workDate, shiftType] = key.split('|')
    return { workDate, shiftType: shiftType as ShiftType }
  })
}

function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'UNKNOWN'
}

interface DoctorList {
  doctors: DoctorOption[]
  error: string | null
}

interface Loaded {
  /** "<doctorUserId>|<Monday yyyy-MM-dd>" these data belong to. */
  key: string
  /** As saved in the database. */
  saved: Set<string>
  /** As edited on the screen. */
  working: Set<string>
  /** Appointments per worked shift; those shifts are locked. */
  appointments: Map<string, number>
  error: string | null
}

/** UC-23 Manage Doctor Working Schedule (mock-up ST_LichBacSi): Staff enter a doctor's shifts week by week. */
export function DoctorSchedulePage() {
  const { t } = useI18n()
  const { query } = useHeaderSearch()
  const [doctorList, setDoctorList] = useState<DoctorList | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [monday, setMonday] = useState(() => mondayOf(new Date()))
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState(false)

  const doctors = useMemo(() => doctorList?.doctors ?? [], [doctorList])
  // The header search filters the doctor list by name or specialty.
  const matches = useMemo(() => {
    const q = normalizeSearch(query)
    if (!q) return doctors
    return doctors.filter((d) => normalizeSearch(`${d.fullName} ${d.specialty}`).includes(q))
  }, [doctors, query])
  // The search only filters the drop-down list; the selected doctor changes only when the user picks one.
  const doctorId = selectedId ?? doctors[0]?.userId ?? null
  // The selected doctor stays in the list even when the search no longer matches it.
  const options = matches.some((d) => d.userId === doctorId)
    ? matches
    : [...doctors.filter((d) => d.userId === doctorId), ...matches]
  const week = toIsoDate(monday)
  const key = `${doctorId}|${week}`
  const current = loaded?.key === key ? loaded : null
  const loading = doctorList === null || (doctorId !== null && current === null)
  const dirty = current !== null && !sameCells(current.saved, current.working)
  const busy = loading || saving

  // Doctor list, once.
  useEffect(() => {
    let cancelled = false
    fetchDoctors()
      .then((list) => {
        if (!cancelled) setDoctorList({ doctors: list, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setDoctorList({ doctors: [], error: codeOf(err) })
      })
    return () => {
      cancelled = true
    }
  }, [])

  // Shifts of the selected doctor and week.
  useEffect(() => {
    if (doctorId === null) return
    let cancelled = false
    const loadKey = `${doctorId}|${week}`
    fetchDoctorWeek(doctorId, week)
      .then((data) => {
        const cells = workingCells(data)
        const appointments = appointmentCounts(data.shifts)
        if (!cancelled) setLoaded({ key: loadKey, saved: cells, working: new Set(cells), appointments, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoaded({ key: loadKey, saved: new Set(), working: new Set(), appointments: new Map(), error: codeOf(err) })
        }
      })
    return () => {
      cancelled = true
    }
  }, [doctorId, week])

  /** Changing doctor or week drops unsaved changes, after asking. */
  const confirmLeave = () => !dirty || window.confirm(t('schedule.staff.discardConfirm'))

  const leaveTo = (change: () => void) => {
    if (!confirmLeave()) return
    setSaveError(null)
    setSavedMessage(false)
    change()
  }

  const toggle = (cell: string) => {
    setSavedMessage(false)
    setLoaded((prev) => {
      if (!prev) return prev
      const working = new Set(prev.working)
      if (working.has(cell)) working.delete(cell)
      else working.add(cell)
      return { ...prev, working }
    })
  }

  const handleCancel = () => {
    setSaveError(null)
    setLoaded((prev) => (prev ? { ...prev, working: new Set(prev.saved) } : prev))
  }

  const handleSave = async () => {
    if (doctorId === null || current === null) return
    setSaving(true)
    setSaveError(null)
    try {
      const data = await saveDoctorWeek(doctorId, week, toShiftInputs(current.working))
      const cells = workingCells(data)
      setLoaded({ key, saved: cells, working: new Set(cells), appointments: appointmentCounts(data.shifts), error: null })
      setSavedMessage(true)
    } catch (err) {
      setSaveError(codeOf(err))
    } finally {
      setSaving(false)
    }
  }

  const error = doctorList?.error ?? current?.error ?? saveError

  let body
  if (loading) {
    body = <div className="schedule-loading">{t('common.loading')}</div>
  } else if (doctors.length === 0 && !doctorList?.error) {
    body = <div className="schedule-loading">{t('schedule.staff.noDoctors')}</div>
  } else if (current && !current.error) {
    body = (
      <WeekScheduleGrid
        monday={monday}
        working={current.working}
        appointments={current.appointments}
        onToggle={toggle}
        disabled={saving}
      />
    )
  }

  return (
    <>
      <div className="card">
        <div className="schedule-toolbar">
          <div>
            <div className="schedule-week-label">{t('schedule.staff.weekly')}</div>
            <div className="layout-subtitle">
              {t('schedule.week')} {weekRangeLabel(monday)}
            </div>
          </div>
          <label className="schedule-doctor">
            {t('schedule.staff.doctor')}
            <select
              value={doctorId ?? ''}
              disabled={busy || doctors.length === 0}
              onChange={(e) => leaveTo(() => setSelectedId(Number(e.target.value)))}
            >
              {options.map((doctor) => (
                <option key={doctor.userId} value={doctor.userId}>
                  {t('role.doctorPrefix')} {doctor.fullName}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="schedule-toolbar">
          <WeekNav monday={monday} disabled={busy} onChange={(next) => leaveTo(() => setMonday(next))} />
        </div>

        {query.trim() !== '' && matches.length === 0 && doctors.length > 0 && (
          <div className="schedule-message">{t('schedule.staff.noMatch')}</div>
        )}
        {body}

        {error && <div className="schedule-message error">{t(errorKey(error))}</div>}
        {savedMessage && <div className="schedule-message success">{t('schedule.staff.saved')}</div>}

        <div className="schedule-actions">
          <button type="button" className="btn-primary" disabled={busy || !dirty} onClick={handleSave}>
            <Icon name="check" size={16} />
            {saving ? t('schedule.staff.saving') : t('schedule.staff.save')}
          </button>
          <button type="button" className="btn-outline" disabled={busy || !dirty} onClick={handleCancel}>
            {t('schedule.staff.cancel')}
          </button>
        </div>
      </div>
      <div className="schedule-note">{t('schedule.staff.note')}</div>
    </>
  )
}

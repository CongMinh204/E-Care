import { useEffect, useMemo, useState } from 'react'
import { ApiError } from '../api/client'
import { fetchDoctorWeek, fetchDoctors, saveDoctorWeek } from '../api/staff/doctorSchedules'
import { Icon } from '../components/Icon'
import { WeekNav } from '../components/WeekNav'
import { WeekScheduleGrid } from '../components/WeekScheduleGrid'
import { addDays, appointmentCounts, cellKey, mondayOf, toIsoDate, weekRangeLabel } from '../components/week'
import { errorKey } from '../i18n/errors'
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
  const [doctorList, setDoctorList] = useState<DoctorList | null>(null)
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [monday, setMonday] = useState(() => mondayOf(new Date()))
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [saving, setSaving] = useState(false)
  const [saveError, setSaveError] = useState<string | null>(null)
  const [savedMessage, setSavedMessage] = useState(false)
  const [copying, setCopying] = useState(false)
  // Result of the last "Copy last week": number of shifts added (0 = nothing new to copy).
  const [copied, setCopied] = useState<number | null>(null)

  const doctors = useMemo(() => doctorList?.doctors ?? [], [doctorList])
  const doctorId = selectedId ?? doctors[0]?.userId ?? null
  const week = toIsoDate(monday)
  const key = `${doctorId}|${week}`
  const current = loaded?.key === key ? loaded : null
  const loading = doctorList === null || (doctorId !== null && current === null)
  const dirty = current !== null && !sameCells(current.saved, current.working)
  const busy = loading || saving || copying
  const today = toIsoDate(new Date())
  // Whole week before today: read-only.
  const pastWeek = toIsoDate(addDays(monday, 6)) < today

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
  const confirmLeave = () => !dirty || window.confirm('Bạn có thay đổi chưa lưu. Bỏ các thay đổi này?')

  const leaveTo = (change: () => void) => {
    if (!confirmLeave()) return
    setSaveError(null)
    setSavedMessage(false)
    setCopied(null)
    change()
  }

  /**
   * Copies the shifts of the previous week into this week (same weekday and shift). Shifts already in this
   * week stay; days already past are left as they are. Nothing is saved until Staff press Save.
   */
  const copyLastWeek = async () => {
    if (doctorId === null || current === null) return
    setCopying(true)
    setSaveError(null)
    setSavedMessage(false)
    setCopied(null)
    try {
      const previous = await fetchDoctorWeek(doctorId, toIsoDate(addDays(monday, -7)))
      const cells = previous.shifts
        .map((shift) => cellKey(toIsoDate(addDays(new Date(`${shift.workDate}T00:00:00`), 7)), shift.shiftType))
        .filter((cell) => cell.slice(0, 10) >= today)
      // Counted here, not inside the state updater (React may run the updater later).
      const added = cells.filter((cell) => !current.working.has(cell))
      setLoaded((prev) => {
        if (!prev || prev.key !== key) return prev
        return { ...prev, working: new Set([...prev.working, ...added]) }
      })
      setCopied(added.length)
    } catch (err) {
      setSaveError(codeOf(err))
    } finally {
      setCopying(false)
    }
  }

  const toggle = (cell: string) => {
    setSavedMessage(false)
    setCopied(null)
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
    setCopied(null)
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
      setCopied(null)
    } catch (err) {
      setSaveError(codeOf(err))
    } finally {
      setSaving(false)
    }
  }

  const error = doctorList?.error ?? current?.error ?? saveError

  let body
  if (loading) {
    body = <div className="schedule-loading">Đang tải…</div>
  } else if (doctors.length === 0 && !doctorList?.error) {
    body = <div className="schedule-loading">Chưa có bác sĩ nào đang hoạt động.</div>
  } else if (current && !current.error) {
    body = (
      <WeekScheduleGrid
        monday={monday}
        working={current.working}
        appointments={current.appointments}
        onToggle={toggle}
        disabled={saving}
        today={today}
      />
    )
  }

  return (
    <>
      <div className="card">
        <div className="schedule-toolbar">
          <div>
            <div className="schedule-week-label">Lịch làm việc theo tuần</div>
            <div className="layout-subtitle">
              Tuần {weekRangeLabel(monday)}
            </div>
          </div>
          <label className="schedule-doctor">
            Bác sĩ
            <select
              value={doctorId ?? ''}
              disabled={busy || doctors.length === 0}
              onChange={(e) => leaveTo(() => setSelectedId(Number(e.target.value)))}
            >
              {doctors.map((doctor) => (
                <option key={doctor.userId} value={doctor.userId}>
                  BS. {doctor.fullName}
                </option>
              ))}
            </select>
          </label>
        </div>

        <div className="schedule-toolbar">
          <WeekNav monday={monday} disabled={busy} onChange={(next) => leaveTo(() => setMonday(next))} />
          <button
            type="button"
            className="btn-outline"
            disabled={busy || pastWeek || doctorId === null || current === null || current.error !== null}
            title="Thêm các ca của tuần trước vào tuần này (cùng thứ, cùng ca). Ca đang có được giữ nguyên; ngày đã qua không đổi."
            onClick={copyLastWeek}
          >
            {copying ? 'Đang tải…' : 'Sao chép tuần trước'}
          </button>
        </div>

        {body}

        {error && <div className="schedule-message error">{errorKey(error)}</div>}
        {pastWeek && <div className="schedule-message">Tuần này đã qua nên chỉ xem, không sửa được.</div>}
        {savedMessage && <div className="schedule-message success">Đã lưu lịch làm việc.</div>}
        {copied !== null && (
          <div className={copied > 0 ? 'schedule-message success' : 'schedule-message'}>
            {copied > 0
              ? `Đã thêm ${String(copied)} ca từ tuần trước. Kiểm tra lại rồi bấm "Lưu lịch".`
              : 'Không có ca mới để thêm: tuần trước trống hoặc tuần này đã có đủ các ca đó.'}
          </div>
        )}

        <div className="schedule-actions">
          <button type="button" className="btn-primary" disabled={busy || !dirty} onClick={handleSave}>
            <Icon name="check" size={16} />
            {saving ? 'Đang lưu…' : 'Lưu lịch'}
          </button>
          <button type="button" className="btn-outline" disabled={busy || !dirty} onClick={handleCancel}>
            Hủy
          </button>
        </div>
      </div>
      <div className="schedule-note">Nhân viên nhập lịch. Khung giờ trống tự hiển thị cho người cao tuổi và người nhà khi đặt lịch khám.</div>
    </>
  )
}

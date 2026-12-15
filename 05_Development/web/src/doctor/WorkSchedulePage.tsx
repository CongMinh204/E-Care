import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { fetchMyWeek } from '../api/doctor/workSchedule'
import { Icon } from '../components/Icon'
import { WeekNav } from '../components/WeekNav'
import { WeekScheduleGrid } from '../components/WeekScheduleGrid'
import { appointmentCounts, cellKey, mondayOf, toIsoDate, weekRangeLabel } from '../components/week'
import { errorKey } from '../i18n/errors'

interface Loaded {
  /** Week (Monday, yyyy-MM-dd) these data belong to. */
  week: string
  working: Set<string>
  appointments: Map<string, number>
  error: string | null
}

/** "My Working Schedule" (mock-up DR_LichLamViec): the doctor views their shifts week by week, read only. */
export function WorkSchedulePage() {
  const [monday, setMonday] = useState(() => mondayOf(new Date()))
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const week = toIsoDate(monday)
  const current = loaded?.week === week ? loaded : null
  const loading = current === null

  useEffect(() => {
    let cancelled = false
    fetchMyWeek(week)
      .then((data) => {
        const working = new Set(data.shifts.map((shift) => cellKey(shift.workDate, shift.shiftType)))
        if (!cancelled) setLoaded({ week, working, appointments: appointmentCounts(data.shifts), error: null })
      })
      .catch((err: unknown) => {
        const code = err instanceof ApiError ? err.code : 'UNKNOWN'
        if (!cancelled) setLoaded({ week, working: new Set(), appointments: new Map(), error: code })
      })
    return () => {
      cancelled = true
    }
  }, [week])

  return (
    <>
      <div className="card">
        <div className="schedule-toolbar">
          <div className="schedule-week-label">
            Tuần {weekRangeLabel(monday)}
          </div>
          <WeekNav monday={monday} onChange={setMonday} disabled={loading} />
        </div>
        {current === null ? (
          <div className="schedule-loading">Đang tải…</div>
        ) : current.error ? (
          <div className="schedule-message error">{errorKey(current.error)}</div>
        ) : (
          <WeekScheduleGrid monday={monday} working={current.working} appointments={current.appointments} />
        )}
      </div>
      <div className="schedule-info">
        <Icon name="shield" size={18} />
        Lịch làm việc do nhân viên trung tâm nhập. Các khung giờ trống tự động hiển thị cho người cao tuổi khi đặt lịch.
      </div>
    </>
  )
}

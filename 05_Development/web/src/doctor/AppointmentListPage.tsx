import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchMyAppointments } from '../api/doctor/appointments'
import { ApiError } from '../api/client'
import { normalizeSearch, useHeaderSearch } from '../app/header-search'
import { Icon, type IconName } from '../components/Icon'
import { badgeKey, badgeOf, dateOf, initials, longDate, timeOf } from '../components/appointment'
import '../css/appointment.css'
import { errorKey, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { AppointmentRange, AppointmentRow, DoctorAppointmentList } from '../types/appointment'

const RANGES: AppointmentRange[] = ['TODAY', 'WEEK', 'ALL']

interface Loaded {
  range: AppointmentRange
  data: DoctorAppointmentList | null
  error: string | null
}

/** What the doctor can do with an appointment, as in the mock-up. */
function actionOf(row: AppointmentRow): { key: MessageKey; primary: boolean } {
  if (row.status === 'Completed') return { key: 'appt.action.viewResult', primary: false }
  if (row.status === 'Booked' && row.checkInTime) return { key: 'appt.action.enterResult', primary: true }
  return { key: 'appt.action.details', primary: false }
}

/** "My appointments" (mock-up DR_LichKham): the doctor's visits and the check-in status entered by Staff. */
export function AppointmentListPage() {
  const { t, language } = useI18n()
  const { query } = useHeaderSearch()
  const navigate = useNavigate()
  const [range, setRange] = useState<AppointmentRange>('TODAY')
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const current = loaded?.range === range ? loaded : null

  useEffect(() => {
    let cancelled = false
    fetchMyAppointments(range)
      .then((data) => {
        if (!cancelled) setLoaded({ range, data, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoaded({ range, data: null, error: err instanceof ApiError ? err.code : 'UNKNOWN' })
      })
    return () => {
      cancelled = true
    }
  }, [range])

  // Counters stay visible while another range loads.
  const stats = current?.data ?? loaded?.data ?? null
  const rows = useMemo(() => {
    const items = current?.data?.items ?? []
    const q = normalizeSearch(query)
    if (!q) return items
    return items.filter((r) => normalizeSearch(`${r.patientName} ${r.patientCode}`).includes(q))
  }, [current, query])

  const cards: { icon: IconName; color: string; label: MessageKey; value: number | undefined; sub?: string }[] = [
    {
      icon: 'calendar',
      color: 'blue',
      label: 'appt.stat.today',
      value: stats?.todayTotal,
      sub: stats ? longDate(stats.today, language) : undefined,
    },
    { icon: 'check', color: 'purple', label: 'appt.stat.checkedIn', value: stats?.todayCheckedIn },
    { icon: 'clipboard', color: 'green', label: 'appt.stat.completed', value: stats?.todayCompleted },
  ]

  let body
  if (current === null) {
    body = <div className="appt-message">{t('common.loading')}</div>
  } else if (current.error) {
    body = <div className="appt-message error">{t(errorKey(current.error))}</div>
  } else if (rows.length === 0) {
    body = <div className="appt-message">{t(query.trim() ? 'appt.noMatch' : 'appt.empty')}</div>
  } else {
    body = (
      <div className="appt-table-wrap">
        <table className="appt-table">
          <thead>
            <tr>
              <th>{t('appt.col.time')}</th>
              <th>{t('appt.col.patient')}</th>
              <th>{t('appt.col.status')}</th>
              <th>{t('appt.col.checkIn')}</th>
              <th aria-label="action" />
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => {
              const badge = badgeOf(row.status, row.checkInTime)
              const action = actionOf(row)
              return (
                <tr key={row.appointmentId}>
                  <td className="appt-time">
                    {timeOf(row.start)}
                    {range !== 'TODAY' && <small>{dateOf(row.start)}</small>}
                  </td>
                  <td>
                    <div className="appt-person">
                      <span className="appt-avatar">{initials(row.patientName)}</span>
                      <div>
                        <div className="appt-person-name">{row.patientName}</div>
                        <div className="appt-person-sub">{row.patientCode}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <span className={`appt-badge ${badge}`}>{t(badgeKey(badge))}</span>
                  </td>
                  <td>
                    {row.checkInTime ? (
                      <span className="appt-checkin-time">{timeOf(row.checkInTime)}</span>
                    ) : (
                      <span className="appt-muted">{t('appt.notCheckedIn')}</span>
                    )}
                  </td>
                  <td style={{ textAlign: 'right' }}>
                    <button
                      type="button"
                      className={action.primary ? 'appt-action primary' : 'appt-action'}
                      onClick={() => navigate(`/doctor/appointments/${row.appointmentId}`)}
                    >
                      {t(action.key)}
                    </button>
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    )
  }

  return (
    <>
      <div className="appt-stats">
        {cards.map((card) => (
          <div key={card.label} className="card appt-stat">
            <span className={`appt-stat-icon ${card.color}`}>
              <Icon name={card.icon} size={22} />
            </span>
            <div>
              <div className="appt-stat-label">{t(card.label)}</div>
              <div className="appt-stat-value">{card.value ?? '–'}</div>
              {card.sub && <div className="appt-stat-sub">{card.sub}</div>}
            </div>
          </div>
        ))}
      </div>
      <div className="card">
        <div className="appt-toolbar">
          <div className="appt-chips" role="tablist">
            {RANGES.map((r) => (
              <button
                key={r}
                type="button"
                role="tab"
                aria-selected={r === range}
                className={r === range ? 'appt-chip active' : 'appt-chip'}
                onClick={() => setRange(r)}
              >
                {t(`appt.range.${r}`)}
              </button>
            ))}
          </div>
        </div>
        {body}
      </div>
    </>
  )
}

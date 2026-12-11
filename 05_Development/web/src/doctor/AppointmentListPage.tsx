import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchMyAppointments, startExam } from '../api/doctor/appointments'
import { ApiError } from '../api/client'
import { Icon, type IconName } from '../components/Icon'
import { PAGE_SIZE, Pagination } from '../components/Pagination'
import { badgeKey, badgeOf, dateOf, initials, longDate, minutesSince, timeOf } from '../components/appointment'
import { useDebouncedValue } from '../components/useDebouncedValue'
import '../css/appointment.css'
import { errorKey, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { AppointmentRange, AppointmentRow, DoctorAppointmentList } from '../types/appointment'

const RANGES: AppointmentRange[] = ['TODAY', 'WEEK', 'ALL']

interface Loaded {
  /** range|search|page the data belongs to. */
  key: string
  data: DoctorAppointmentList | null
  error: string | null
}

/** What the doctor can do with an appointment, as in the mock-up. */
function actionOf(row: AppointmentRow): { key: MessageKey; primary: boolean } {
  if (row.status === 'Completed') return { key: 'appt.action.viewResult', primary: false }
  if (row.status === 'Booked' && row.examStartedAt) return { key: 'appt.action.continueExam', primary: true }
  if (row.status === 'Booked' && row.checkInTime) return { key: 'appt.action.enterResult', primary: true }
  return { key: 'appt.action.details', primary: false }
}

/** The list is reloaded this often so newly checked-in patients appear in the queue. */
const REFRESH_MS = 30_000

/**
 * "My appointments" (mock-up DR_LichKham): today's queue of checked-in patients (by queue number, with the
 * waiting time and a "Call in" button), then the doctor's visits and the check-in status entered by Staff.
 * Search and paging are done by the back end; the search is sent once the doctor stops typing (debounce).
 */
export function AppointmentListPage() {
  const { t, language } = useI18n()
  const navigate = useNavigate()
  const [range, setRange] = useState<AppointmentRange>('TODAY')
  const [query, setQuery] = useState('')
  const [page, setPage] = useState(0)
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [tick, setTick] = useState(0)
  const [calling, setCalling] = useState<number | null>(null)
  const [callError, setCallError] = useState<string | null>(null)
  const search = useDebouncedValue(query.trim())
  const key = `${range}|${search}|${page}`

  // Reload every 30 seconds (the queue changes when Staff check patients in).
  useEffect(() => {
    const timer = window.setInterval(() => setTick((n) => n + 1), REFRESH_MS)
    return () => window.clearInterval(timer)
  }, [])
  // While the next page or search loads, the previous rows stay on screen (dimmed).
  const pending = loaded?.key !== key

  useEffect(() => {
    let cancelled = false
    fetchMyAppointments(range, { q: search, page, size: PAGE_SIZE })
      .then((data) => {
        if (cancelled) return
        // The list got shorter than the page (e.g. another device changed it): go to its last page.
        if (data.totalPages > 0 && page >= data.totalPages) setPage(data.totalPages - 1)
        else setLoaded({ key, data, error: null })
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoaded({ key, data: null, error: err instanceof ApiError ? err.code : 'UNKNOWN' })
      })
    return () => {
      cancelled = true
    }
  }, [key, range, search, page, tick])

  /** "Call in": the waiting patient enters the exam room, then the exam page opens. */
  const callIn = async (row: AppointmentRow) => {
    setCalling(row.appointmentId)
    setCallError(null)
    try {
      if (!row.examStartedAt) await startExam(row.appointmentId)
      navigate(`/doctor/appointments/${row.appointmentId}`)
    } catch (err) {
      setCallError(err instanceof ApiError ? err.code : 'UNKNOWN')
      setTick((n) => n + 1)
    } finally {
      setCalling(null)
    }
  }

  const queue = queueOf(loaded)
  const now = new Date()

  const data = loaded?.data ?? null
  const rows = data?.items ?? []

  const cards: { icon: IconName; color: string; label: MessageKey; value: number | undefined; sub?: string }[] = [
    {
      icon: 'calendar',
      color: 'blue',
      label: 'appt.stat.today',
      value: data?.todayTotal,
      sub: data ? longDate(data.today, language) : undefined,
    },
    { icon: 'check', color: 'purple', label: 'appt.stat.checkedIn', value: data?.todayCheckedIn },
    { icon: 'clipboard', color: 'green', label: 'appt.stat.completed', value: data?.todayCompleted },
  ]

  let body
  if (loaded === null) {
    body = <div className="appt-message">{t('common.loading')}</div>
  } else if (loaded.error && !pending) {
    body = <div className="appt-message error">{t(errorKey(loaded.error))}</div>
  } else if (rows.length === 0) {
    body = <div className="appt-message">{t(pending ? 'common.loading' : search ? 'appt.noMatch' : 'appt.empty')}</div>
  } else {
    body = (
      <div className={pending ? 'appt-table-wrap pending' : 'appt-table-wrap'} aria-busy={pending}>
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
              const badge = badgeOf(row.status, row.checkInTime, row.examStartedAt)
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
                        {row.reason && (
                          <div className="appt-reason" title={row.reason}>
                            {t('appt.reason')}: {row.reason}
                          </div>
                        )}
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
        {data && (
          <Pagination
            page={data.page}
            pageCount={data.totalPages}
            total={data.totalItems}
            pageSize={data.size}
            onChange={setPage}
          />
        )}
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
      <div className="card appt-queue-card">
        <h2 className="appt-card-title">
          {t('queue.title')} <span className="appt-tab-count">{queue.length}</span>
        </h2>
        {callError && <div className="appt-error">{t(errorKey(callError))}</div>}
        {queue.length === 0 ? (
          <div className="appt-muted">{t('queue.empty')}</div>
        ) : (
          <ul className="appt-queue-list">
            {queue.map((row) => (
              <li key={row.appointmentId} className={row.examStartedAt ? 'in-exam' : undefined}>
                <span className="appt-queue">{row.queueNumber ?? '–'}</span>
                <div className="appt-queue-person">
                  <div className="appt-person-name">{row.patientName}</div>
                  <div className="appt-person-sub">
                    {row.patientCode} · {t('queue.booked')} {timeOf(row.start)}
                  </div>
                  {row.reason && (
                    <div className="appt-reason" title={row.reason}>
                      {t('appt.reason')}: {row.reason}
                    </div>
                  )}
                </div>
                <div className="appt-queue-wait">
                  {row.examStartedAt ? (
                    <span className="appt-badge InExam">{t('appt.status.InExam')}</span>
                  ) : (
                    <>
                      <span>
                        {t('checkIn.arrivedAt')} {timeOf(row.checkInTime ?? row.start)}
                      </span>
                      <span className="appt-muted">
                        {t('checkIn.waitingFor').replace(
                          '{n}',
                          String(Math.max(0, minutesSince(row.checkInTime ?? row.start, now))),
                        )}
                      </span>
                    </>
                  )}
                </div>
                <button
                  type="button"
                  className="appt-action primary"
                  disabled={calling !== null}
                  onClick={() => callIn(row)}
                >
                  {t(row.examStartedAt ? 'appt.action.continueExam' : 'queue.callIn')}
                </button>
              </li>
            ))}
          </ul>
        )}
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
                onClick={() => {
                  setRange(r)
                  setPage(0)
                }}
              >
                {t(`appt.range.${r}`)}
              </button>
            ))}
          </div>
          <label className="appt-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={query}
              placeholder={t('appt.search')}
              aria-label={t('appt.search')}
              onChange={(e) => {
                setQuery(e.target.value)
                setPage(0)
              }}
            />
          </label>
        </div>
        {body}
      </div>
    </>
  )
}

/** Today's queue of the last loaded list (kept while the next page loads). */
function queueOf(loaded: Loaded | null): AppointmentRow[] {
  return loaded?.data?.queue ?? []
}

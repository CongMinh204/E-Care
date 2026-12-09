import { useEffect, useMemo, useState } from 'react'
import { checkInAppointment, fetchTodayCheckIns } from '../api/appointments'
import { ApiError } from '../api/client'
import { normalizeSearch } from '../app/header-search'
import { Icon, type IconName } from '../components/Icon'
import { badgeKey, dateOf, initials, timeOf } from '../components/appointment'
import '../components/appointment.css'
import { errorKey, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { AppointmentRow, CheckInList } from '../types/appointment'

function codeOf(err: unknown): string {
  return err instanceof ApiError ? err.code : 'UNKNOWN'
}

/**
 * UC-65 Check In Patient (mock-up ST_CheckIn). The staff member verifies the patient's identity at the desk,
 * then checks in today's booked appointment; the back end saves check_in_time and notifies the doctor.
 */
export function CheckInPage() {
  const { t } = useI18n()
  const [list, setList] = useState<CheckInList | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [search, setSearch] = useState('')
  const [doctorId, setDoctorId] = useState<number | 'all'>('all')
  const [selected, setSelected] = useState<AppointmentRow | null>(null)
  const [saving, setSaving] = useState(false)
  const [actionError, setActionError] = useState<string | null>(null)
  const [done, setDone] = useState(false)

  useEffect(() => {
    let cancelled = false
    fetchTodayCheckIns()
      .then((data) => {
        if (!cancelled) setList(data)
      })
      .catch((err: unknown) => {
        if (!cancelled) setLoadError(codeOf(err))
      })
    return () => {
      cancelled = true
    }
  }, [])

  const doctors = useMemo(() => {
    const byId = new Map<number, string>()
    for (const row of list?.items ?? []) byId.set(row.doctorId, row.doctorName)
    return [...byId].sort((a, b) => a[1].localeCompare(b[1]))
  }, [list])

  const rows = useMemo(() => {
    const q = normalizeSearch(search)
    return (list?.items ?? []).filter(
      (r) =>
        (doctorId === 'all' || r.doctorId === doctorId) &&
        (!q || normalizeSearch(`${r.patientName} ${r.patientCode} ${r.patientPhone}`).includes(q)),
    )
  }, [list, search, doctorId])

  const openDialog = (row: AppointmentRow) => {
    setActionError(null)
    setDone(false)
    setSelected(row)
  }

  const confirmCheckIn = async () => {
    if (!selected) return
    setSaving(true)
    setActionError(null)
    try {
      const updated = await checkInAppointment(selected.appointmentId)
      setList((prev) =>
        prev
          ? {
              ...prev,
              checkedIn: prev.checkedIn + 1,
              waiting: Math.max(0, prev.waiting - 1),
              items: prev.items.map((r) => (r.appointmentId === updated.appointmentId ? updated : r)),
            }
          : prev,
      )
      setSelected(null)
      setDone(true)
    } catch (err) {
      const code = codeOf(err)
      setActionError(code)
      // Someone else checked the patient in: reload so the row shows the real state.
      if (code === 'ALREADY_CHECKED_IN') {
        fetchTodayCheckIns().then(setList).catch(() => undefined)
      }
    } finally {
      setSaving(false)
    }
  }

  const cards: { icon: IconName; color: string; label: MessageKey; value: number | undefined; sub?: string }[] = [
    {
      icon: 'calendar',
      color: 'blue',
      label: 'checkIn.stat.today',
      value: list?.total,
      sub: list ? dateOf(list.date) : undefined,
    },
    { icon: 'check', color: 'green', label: 'checkIn.stat.checkedIn', value: list?.checkedIn },
    { icon: 'clipboard', color: 'amber', label: 'checkIn.stat.waiting', value: list?.waiting },
  ]

  let body
  if (loadError) {
    body = <div className="appt-message error">{t(errorKey(loadError))}</div>
  } else if (list === null) {
    body = <div className="appt-message">{t('common.loading')}</div>
  } else if (list.items.length === 0) {
    body = <div className="appt-message">{t('checkIn.empty')}</div>
  } else if (rows.length === 0) {
    body = <div className="appt-message">{t('appt.noMatch')}</div>
  } else {
    body = (
      <div className="appt-table-wrap">
        <table className="appt-table">
          <thead>
            <tr>
              <th>{t('appt.col.time')}</th>
              <th>{t('appt.col.patient')}</th>
              <th>{t('appt.col.doctor')}</th>
              <th>{t('appt.col.status')}</th>
              <th>{t('appt.col.checkIn')}</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.appointmentId}>
                <td className="appt-time">{timeOf(row.start)}</td>
                <td>
                  <div className="appt-person">
                    <span className="appt-avatar">{initials(row.patientName)}</span>
                    <div>
                      <div className="appt-person-name">{row.patientName}</div>
                      <div className="appt-person-sub">
                        {row.patientCode} · {row.patientPhone}
                      </div>
                    </div>
                  </div>
                </td>
                <td>
                  {t('role.doctorPrefix')} {row.doctorName}
                </td>
                <td>
                  <span className={`appt-badge ${row.status}`}>{t(badgeKey(row.status))}</span>
                </td>
                <td>
                  {row.checkInTime ? (
                    <span className="appt-badge Completed">
                      {t('checkIn.checkedInAt')} {timeOf(row.checkInTime)}
                    </span>
                  ) : row.status === 'Booked' ? (
                    <button type="button" className="appt-action primary" onClick={() => openDialog(row)}>
                      <Icon name="check" size={14} /> {t('checkIn.button')}
                    </button>
                  ) : (
                    <span className="appt-muted">–</span>
                  )}
                </td>
              </tr>
            ))}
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
        {done && <div className="appt-success">{t('checkIn.done')}</div>}
        {actionError && !selected && <div className="appt-error">{t(errorKey(actionError))}</div>}
        <div className="appt-toolbar">
          <label className="appt-search">
            <Icon name="search" size={16} />
            <input
              type="search"
              value={search}
              placeholder={t('checkIn.search')}
              aria-label={t('checkIn.search')}
              onChange={(e) => setSearch(e.target.value)}
            />
          </label>
          <label className="appt-select">
            {t('appt.col.doctor')}
            <select
              value={doctorId}
              onChange={(e) => setDoctorId(e.target.value === 'all' ? 'all' : Number(e.target.value))}
            >
              <option value="all">{t('checkIn.allDoctors')}</option>
              {doctors.map(([id, name]) => (
                <option key={id} value={id}>
                  {t('role.doctorPrefix')} {name}
                </option>
              ))}
            </select>
          </label>
        </div>
        {body}
        <div className="appt-footer-note">{t('checkIn.footer')}</div>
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
            <h2 id="checkin-title">{t('checkIn.dialogTitle')}</h2>
            <div className="appt-info">
              <Icon name="shield" size={18} />
              {t('checkIn.dialogText')}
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
            {actionError && <div className="appt-error">{t(errorKey(actionError))}</div>}
            <div className="appt-buttons">
              <button type="button" className="btn-secondary" disabled={saving} onClick={() => setSelected(null)}>
                {t('checkIn.cancel')}
              </button>
              <button type="button" className="btn-primary" disabled={saving} onClick={confirmCheckIn}>
                {t('checkIn.confirm')}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  )
}

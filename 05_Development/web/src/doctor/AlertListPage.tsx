import { errorMessage, useI18n } from '../i18n/context'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import { doctorApi } from '../api/doctor/doctorApi'
import {
  acknowledgePatientAlert, fetchPatientAlert, fetchPatientAlerts, resolvePatientAlert,
} from '../api/doctor/patients'
import { fetchPatientProfile } from '../api/common/patients'
import type { AlertStatus, DoctorAlert, DoctorPatient, Severity } from '../api/doctor/doctorApi'
import type { PatientProfile } from '../types/clinical'
import { fmtDay } from './doctorFormat'
import { formatClinicDate } from './patientList'
import { Chip, IconCheck, IconPulse, IconSliders } from './DoctorUi'

type Filter = 'ALL' | AlertStatus
const FILTERS: { key: Filter; label: string }[] = [
  { key: 'ALL', label: 'Tất cả' },
  { key: 'OPEN', label: 'Đang mở' },
  { key: 'ACKNOWLEDGED', label: 'Đã xác nhận' },
  { key: 'RESOLVED', label: 'Đã xử lý' },
]
const STATUS: Record<AlertStatus, { tone: 'red' | 'blue' | 'green'; label: string }> = {
  OPEN: { tone: 'red', label: 'Đang mở' },
  ACKNOWLEDGED: { tone: 'blue', label: 'Đã xác nhận' },
  RESOLVED: { tone: 'green', label: 'Đã xử lý' },
}
const SEVERITY: Record<Severity, { tone: 'red' | 'amber'; label: string }> = {
  CRITICAL: { tone: 'red', label: 'Nghiêm trọng' },
  WARNING: { tone: 'amber', label: 'Cảnh báo' },
}

const POLL_MS = 2_000
const LIST_HEIGHT_PX = 462

export default function AlertListPage() {
  const [params] = useSearchParams()
  const navigate = useNavigate()
  const [databaseDrafts, setDatabaseDrafts] = useState<Record<string, string>>({})
  const patientId = params.get('patientId')
  const alertId = params.get('alertId')
  if (patientId !== null || alertId !== null) {
    if (!patientId || !alertId || !/^[1-9]\d*$/.test(patientId) || !/^[1-9]\d*$/.test(alertId)
      || !Number.isSafeInteger(Number(patientId)) || !Number.isSafeInteger(Number(alertId))) {
      return <div className="dr-page">
        <div role="alert" className="dr-msg dr-msg--err">Liên kết cảnh báo không hợp lệ.</div>
        <button type="button" className="dr-btn dr-btn--soft"
          onClick={() => navigate('/doctor/patients')}>← Danh sách bệnh nhân</button>
      </div>
    }
    return <AlertScreen key={`patient-${patientId}-alert-${alertId}`} patientId={patientId}
      requestedAlertId={Number(alertId)} databaseDrafts={databaseDrafts}
      onDatabaseDraftChange={(id, note) => setDatabaseDrafts(previous => {
        const updated = { ...previous }
        const key = `${patientId}:${id}`
        if (note === null) delete updated[key]
        else updated[key] = note
        return updated
      })} />
  }
  return <AlertScreen key="live-watch" />
}

interface AlertScreenProps {
  patientId?: string
  requestedAlertId?: number
  databaseDrafts?: Record<string, string>
  onDatabaseDraftChange?: (alertId: number, note: string | null) => void
}

function AlertScreen({ patientId, requestedAlertId, databaseDrafts, onDatabaseDraftChange }: AlertScreenProps) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const [list, setList] = useState<DoctorAlert[]>([])
  const [patientMap, setPatientMap] = useState<Record<string, DoctorPatient>>({})
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [profileStatus, setProfileStatus] = useState<'loading' | 'ready' | 'error'>('loading')
  const [profileRetry, setProfileRetry] = useState(0)
  const [filter, setFilter] = useState<Filter>('ALL')
  const [selId, setSelId] = useState<number | null>(null)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  const aliveRef = useRef(true)
  const inFlightRef = useRef(false)
  const requestVersion = useRef(0)
  const mutating = useRef(false)

  const fetchAlerts = useCallback(
    async (silent: boolean, force = false) => {
      if (!force && (inFlightRef.current || mutating.current)) return
      const version = ++requestVersion.current
      inFlightRef.current = true
      try {
        let data: DoctorAlert[]
        if (patientId && requestedAlertId !== undefined) {
          const [unresolved, selected] = await Promise.all([
            fetchPatientAlerts(patientId), fetchPatientAlert(patientId, requestedAlertId),
          ])
          data = [selected, ...unresolved.filter(alert => alert.id !== selected.id)]
        } else {
          data = await doctorApi.listAlerts()
        }
        if (!aliveRef.current || version !== requestVersion.current) return
        setList(data)
        if (!silent || patientId) setError(null)
      } catch (e) {
        if (!aliveRef.current || version !== requestVersion.current) return
        if (patientId) setList([])
        if (!silent || patientId) setError(errorMessage(t, e))
      } finally {
        if (version === requestVersion.current) {
          inFlightRef.current = false
          if (aliveRef.current) setLoading(false)
        }
      }
    },
    [patientId, requestedAlertId, t],
  )

  useEffect(() => {
    aliveRef.current = true
    void fetchAlerts(false)

    if (!patientId) doctorApi
      .listPatients()
      .then((ps) => {
        if (!aliveRef.current) return
        setPatientMap((prev) => {
          const next = { ...prev }
          for (const p of ps) {
            next[p.id] = { ...prev[p.id], ...p }
          }
          return next
        })
      })
      .catch(() => {})

    const timer = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        void fetchAlerts(true)
      }
    }, POLL_MS)

    const onVisibility = () => {
      if (document.visibilityState === 'visible') {
        void fetchAlerts(true)
      }
    }
    document.addEventListener('visibilitychange', onVisibility)

    return () => {
      aliveRef.current = false
      inFlightRef.current = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [fetchAlerts, patientId])

  const shown = useMemo(
    () => (filter === 'ALL' ? list : list.filter((a) => a.status === filter)),
    [list, filter],
  )

  const sel = patientId ? shown.find(alert => alert.id === requestedAlertId) ?? null
    : shown.find((a) => a.id === selId) ?? shown[0] ?? null
  const noteValue = !sel ? '' : patientId
    ? sel.status === 'RESOLVED' ? sel.note : databaseDrafts?.[`${patientId}:${sel.id}`] ?? sel.note
    : drafts[sel.id] ?? sel.note

  useEffect(() => {
    const pid = sel?.patient.id
    if (!pid) return
    let active = true
    if (patientId) {
      fetchPatientProfile(patientId)
        .then(data => {
          if (active) {
            setProfile(data)
            setProfileStatus('ready')
          }
        })
        .catch(() => {
          if (active) {
            setProfile(null)
            setProfileStatus('error')
          }
        })
      return () => { active = false }
    }
    doctorApi
      .getPatient(pid)
      .then((detail) => {
        if (!active || !aliveRef.current) return
        setPatientMap((prev) => ({
          ...prev,
          [pid]: { ...prev[pid], ...detail },
        }))
      })
      .catch(() => {})
    return () => {
      active = false
    }
  }, [sel?.patient.id, patientId, profileRetry])

  const contacts = useMemo(() => {
    const pInfo = sel ? patientMap[sel.patient.id] : undefined
    const patientName = pInfo?.name || sel?.patient.name || 'Bệnh nhân'
    const patientPhone = patientId ? profile?.phone ?? null : pInfo?.phone ?? null
    const relativeName = pInfo?.relativeName || 'Nguyễn Văn Hùng'
    const relativePhone = pInfo?.relativePhone ?? null

    return [
      {
        key: 'patient',
        roleLabel: 'Bệnh nhân',
        name: patientName,
        phone: patientPhone,
      },
      ...(!patientId ? [{
        key: 'relative',
        roleLabel: 'Người thân',
        name: relativeName,
        phone: relativePhone,
      }] : []),
      {
        key: 'emergency',
        roleLabel: 'Cấp cứu y tế',
        name: 'Tổng đài 115',
        phone: '115',
      },
    ]
  }, [sel, patientMap, patientId, profile])

  const apply = (next: DoctorAlert) => setList((cur) => cur.map((a) => (a.id === next.id ? next : a)))

  const run = async (job: () => Promise<DoctorAlert>) => {
    if (mutating.current) return
    mutating.current = true
    requestVersion.current++
    inFlightRef.current = false
    setBusy(true)
    setError(null)
    try {
      const next = await job()
      if (!aliveRef.current) return
      apply(next)
      if (patientId && next.status === 'RESOLVED') {
        onDatabaseDraftChange?.(next.id, null)
      }
      await fetchAlerts(true, true)
    } catch (e) {
      if (aliveRef.current) setError(errorMessage(t, e))
    } finally {
      mutating.current = false
      if (aliveRef.current) setBusy(false)
    }
  }

  return (
    <div className="dr-page">
      {patientId && <div>
        <button type="button" className="dr-btn dr-btn--soft" onClick={() => {
          const from = location.state?.from
          navigate(typeof from === 'string' && /^\/doctor\/patients(?:\?|$)/.test(from)
            ? from : '/doctor/patients', { state: location.state?.listState })
        }}>← Danh sách bệnh nhân</button>
      </div>}
      {patientId && error && !sel && <div className="dr-msg dr-msg--err" role="alert">{error}</div>}
      <div className="dr-filters">
        {FILTERS.map((f) => (
          <button
            key={f.key}
            type="button"
            className={`dr-pill ${filter === f.key ? 'dr-pill--on' : ''}`}
            onClick={() => setFilter(f.key)}
          >
            {f.label}
          </button>
        ))}
      </div>

      <div className="dr-md">
        <div
          className="dr-card dr-list"
          style={{
            height: LIST_HEIGHT_PX,
            maxHeight: LIST_HEIGHT_PX,
            overflowY: 'auto',
            boxSizing: 'border-box',
            paddingRight: 6,
          }}
        >
          {shown.map((a) => (
            <button
              key={a.id}
              type="button"
              onClick={() => {
                if (patientId) navigate(`/doctor/alerts?patientId=${patientId}&alertId=${a.id}`,
                  { replace: true, state: location.state })
                else setSelId(a.id)
              }}
              className={`dr-list__item ${sel?.id === a.id ? 'dr-list__item--on' : ''}`}
            >
              <span className="dr-list__row">
                <strong>{a.title}</strong>
                <Chip tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Chip>
              </span>
              <small>{a.patient.name} · {patientId ? formatClinicDate(a.at, true) : fmtDay(a.at, true)}</small>
            </button>
          ))}
          {shown.length === 0 && <div className="dr-empty">
            {loading ? 'Đang tải cảnh báo...' : error && patientId ? 'Không tải được cảnh báo.' : 'Không có cảnh báo nào.'}
          </div>}
        </div>

        {sel ? (
          <div className="dr-card dr-detail">
            <div className="dr-detail__head">
              <h3>{sel.title}</h3>
              <Chip tone={SEVERITY[sel.severity].tone}>{SEVERITY[sel.severity].label}</Chip>
            </div>
            <p className="dr-detail__meta">
              {sel.patient.name} · {patientId ? formatClinicDate(sel.at, true) : fmtDay(sel.at, true)} · {STATUS[sel.status].label}
            </p>

            <div className="dr-tiles">
              {sel.facts.map((f) => (
                <div key={f.label} className="dr-tile">
                  <span className={`dr-tile__icon ${f.kind === 'reading' ? 'dr-tile__icon--red' : 'dr-tile__icon--amber'}`}>
                    {f.kind === 'reading' ? <IconPulse /> : <IconSliders />}
                  </span>
                  <span>
                    <small>{f.label}</small>
                    <strong>{f.value}</strong>
                  </span>
                </div>
              ))}
            </div>

            <label className="dr-label" htmlFor="alert-note">Ghi chú xử lý</label>
            <textarea
              id="alert-note"
              className="dr-textarea"
              value={noteValue}
              readOnly={sel.status === 'RESOLVED' || Boolean(patientId && busy)}
              maxLength={500}
              onChange={(e) => {
                if (patientId) onDatabaseDraftChange?.(sel.id, e.target.value)
                else setDrafts((d) => ({ ...d, [sel.id]: e.target.value }))
              }}
              placeholder="Ghi chú sau khi liên hệ bệnh nhân..."
            />

            {error && <div className="dr-msg dr-msg--err">{error}</div>}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${patientId ? 2 : 3}, minmax(0, 1fr))`,
                gap: 10,
                marginTop: 12,
                marginBottom: 12,
              }}
            >
              {contacts.map((c) =>
                c.phone ? (
                  <a
                    key={c.key}
                    href={`tel:${c.phone}`}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      textDecoration: 'none',
                      color: '#0f172a',
                    }}
                  >
                    <span style={{ fontSize: 12, color: '#64748b', fontWeight: 600 }}>
                      {c.roleLabel} · {c.name}
                    </span>
                    <strong
                      style={{
                        fontSize: 14,
                        color: c.key === 'emergency' ? '#dc2626' : '#1d4ed8',
                      }}
                    >
                      {c.phone}
                    </strong>
                  </a>
                ) : (
                  <div
                    key={c.key}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 2,
                      padding: '10px 12px',
                      borderRadius: 10,
                      background: '#f8fafc',
                      border: '1px solid #e2e8f0',
                      color: '#64748b',
                    }}
                  >
                    <span style={{ fontSize: 12, fontWeight: 600 }}>
                      {c.roleLabel} · {c.name}
                    </span>
                    {patientId && c.key === 'patient' && profileStatus !== 'ready' ? <>
                      <strong style={{ fontSize: 14 }}>
                        {profileStatus === 'loading' ? 'Đang tải số điện thoại...' : 'Không tải được số điện thoại.'}
                      </strong>
                      {profileStatus === 'error' && <button type="button" className="dr-link-btn"
                        onClick={() => {
                          setProfileStatus('loading')
                          setProfileRetry(value => value + 1)
                        }}>Thử lại số điện thoại</button>}
                    </> : <strong style={{ fontSize: 14 }}>Chưa có SĐT</strong>}
                  </div>
                ),
              )}
            </div>

            <div className="dr-actions">
              <button
                type="button"
                className="dr-btn dr-btn--soft"
                disabled={busy || sel.status !== 'OPEN'}
                onClick={() => run(() => patientId
                  ? acknowledgePatientAlert(patientId, sel.id) : doctorApi.acknowledgeAlert(sel.id))}
              >
                <IconCheck /> Xác nhận đã nhận
              </button>
              <button
                type="button"
                className="dr-btn"
                disabled={busy || sel.status === 'RESOLVED'}
                onClick={() => run(() => patientId
                  ? resolvePatientAlert(patientId, sel.id, noteValue) : doctorApi.resolveAlert(sel.id, noteValue))}
              >
                <IconCheck /> Đánh dấu đã xử lý
              </button>
            </div>
          </div>
        ) : (
          <div className="dr-card dr-detail dr-empty">Chọn một cảnh báo để xem chi tiết.</div>
        )}
      </div>
    </div>
  )
}

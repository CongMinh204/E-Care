import { errorMessage, useI18n } from '../i18n/context'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { doctorApi } from '../api/doctor/doctorApi'
import type { AlertStatus, DoctorAlert, DoctorPatient, Severity } from '../api/doctor/doctorApi'
import { fmtDay } from './doctorFormat'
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
  const { t } = useI18n()
  const [list, setList] = useState<DoctorAlert[]>([])
  const [patientMap, setPatientMap] = useState<Record<string, DoctorPatient>>({})
  const [filter, setFilter] = useState<Filter>('ALL')
  const [selId, setSelId] = useState<number | null>(null)
  const [drafts, setDrafts] = useState<Record<number, string>>({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const aliveRef = useRef(true)
  const inFlightRef = useRef(false)

  const fetchAlerts = useCallback(
    async (silent: boolean) => {
      if (inFlightRef.current) return
      inFlightRef.current = true
      try {
        const d = await doctorApi.listAlerts()
        if (!aliveRef.current) return
        setList(d)
        if (!silent) setError(null)
      } catch (e) {
        if (!aliveRef.current) return
        if (!silent) setError(errorMessage(t, e))
      } finally {
        inFlightRef.current = false
      }
    },
    [t],
  )

  useEffect(() => {
    aliveRef.current = true
    void fetchAlerts(false)

    doctorApi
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
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', onVisibility)
    }
  }, [fetchAlerts])

  const shown = useMemo(
    () => (filter === 'ALL' ? list : list.filter((a) => a.status === filter)),
    [list, filter],
  )

  const sel = shown.find((a) => a.id === selId) ?? shown[0] ?? null
  const noteValue = sel ? (drafts[sel.id] ?? sel.note) : ''

  useEffect(() => {
    const pid = sel?.patient.id
    if (!pid) return
    let active = true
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
  }, [sel?.patient.id])

  const contacts = useMemo(() => {
    const pInfo = sel ? patientMap[sel.patient.id] : undefined
    const patientName = pInfo?.name || sel?.patient.name || 'Bệnh nhân'
    const patientPhone = pInfo?.phone ?? null
    const relativeName = pInfo?.relativeName || 'Nguyễn Văn Hùng'
    const relativePhone = pInfo?.relativePhone ?? null

    return [
      {
        key: 'patient',
        roleLabel: 'Bệnh nhân',
        name: patientName,
        phone: patientPhone,
      },
      {
        key: 'relative',
        roleLabel: 'Người thân',
        name: relativeName,
        phone: relativePhone,
      },
      {
        key: 'emergency',
        roleLabel: 'Cấp cứu y tế',
        name: 'Tổng đài 115',
        phone: '115',
      },
    ]
  }, [sel, patientMap])

  const apply = (next: DoctorAlert) => setList((cur) => cur.map((a) => (a.id === next.id ? next : a)))

  const run = async (job: () => Promise<DoctorAlert>) => {
    setBusy(true)
    setError(null)
    try {
      apply(await job())
      await fetchAlerts(true)
    } catch (e) {
      setError(errorMessage(t, e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dr-page">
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
              onClick={() => setSelId(a.id)}
              className={`dr-list__item ${sel?.id === a.id ? 'dr-list__item--on' : ''}`}
            >
              <span className="dr-list__row">
                <strong>{a.title}</strong>
                <Chip tone={STATUS[a.status].tone}>{STATUS[a.status].label}</Chip>
              </span>
              <small>{a.patient.name} · {fmtDay(a.at, true)}</small>
            </button>
          ))}
          {shown.length === 0 && <div className="dr-empty">Không có cảnh báo nào.</div>}
        </div>

        {sel ? (
          <div className="dr-card dr-detail">
            <div className="dr-detail__head">
              <h3>{sel.title}</h3>
              <Chip tone={SEVERITY[sel.severity].tone}>{SEVERITY[sel.severity].label}</Chip>
            </div>
            <p className="dr-detail__meta">
              {sel.patient.name} · {fmtDay(sel.at, true)} · {STATUS[sel.status].label}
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
              readOnly={sel.status === 'RESOLVED'}
              maxLength={500}
              onChange={(e) => setDrafts((d) => ({ ...d, [sel.id]: e.target.value }))}
              placeholder="Ghi chú sau khi liên hệ bệnh nhân..."
            />

            {error && <div className="dr-msg dr-msg--err">{error}</div>}

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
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
                    <strong style={{ fontSize: 14 }}>Chưa có SĐT</strong>
                  </div>
                ),
              )}
            </div>

            <div className="dr-actions">
              <button
                type="button"
                className="dr-btn dr-btn--soft"
                disabled={busy || sel.status !== 'OPEN'}
                onClick={() => run(() => doctorApi.acknowledgeAlert(sel.id))}
              >
                <IconCheck /> Xác nhận đã nhận
              </button>
              <button
                type="button"
                className="dr-btn"
                disabled={busy || sel.status === 'RESOLVED'}
                onClick={() => run(() => doctorApi.resolveAlert(sel.id, noteValue))}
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
import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import {
  createDoctorCareOrder,
  getDoctorCareOrderDetail,
  listDoctorCareOrderPatients,
  listDoctorCareOrders,
  type DoctorPatientOption,
  type NextAvailablePayload,
  type NursingCareOrderDetail,
  type NursingCareOrderItem,
} from '../api/doctor/careOrders'
import { errorMessage, useI18n } from '../i18n/context'
import '../css/doctor.css'

const ORDER_TYPES = [
  'Tiêm',
  'Thay băng',
  'Đo chỉ số sinh tồn',
  'Hỗ trợ uống thuốc',
  'Khác',
]

const QUICK_ORDER_DURATIONS = [
  { label: '+30 phút', minutes: 30 },
  { label: '+1 giờ', minutes: 60 },
  { label: '+2 giờ', minutes: 120 },
]

type OrderFilter = 'all' | 'open' | 'in_progress' | 'completed'

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function toDatetimeLocal(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}T${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}`
}

function formatTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}`
}

function orderStatusMeta(
  item: NursingCareOrderItem,
): { label: string; cls: 'dr-chip--green' | 'dr-chip--amber' | 'dr-chip--blue' } {
  if (item.status === 'Completed') return { label: 'Hoàn tất', cls: 'dr-chip--green' }
  if (item.checkInTime) return { label: 'Đang thực hiện', cls: 'dr-chip--blue' }
  return { label: 'Đang mở', cls: 'dr-chip--amber' }
}

function formatNurseName(name: string | null): string {
  if (!name) return '—'
  return name.startsWith('ĐD.') ? name : `ĐD. ${name}`
}

/** DR_TaoYLenh — Doctor creates nursing care orders & tracks recent orders (UC-58). */
export default function CareOrdersPage() {
  const { t } = useI18n()
  const [patients, setPatients] = useState<DoctorPatientOption[]>([])
  const [orders, setOrders] = useState<NursingCareOrderItem[]>([])
  const [loading, setLoading] = useState(true)
  const [filter, setFilter] = useState<OrderFilter>('all')

  const defaultStart = new Date(Date.now() + 30 * 60_000)
  const defaultEnd = new Date(defaultStart.getTime() + 60 * 60_000)

  const [patientId, setPatientId] = useState<string>('')
  const [orderTitle, setOrderTitle] = useState('')
  const [orderType, setOrderType] = useState(ORDER_TYPES[0])
  const [instructions, setInstructions] = useState('')
  const [scheduledStart, setScheduledStart] = useState(() => toDatetimeLocal(defaultStart))
  const [scheduledEnd, setScheduledEnd] = useState(() => toDatetimeLocal(defaultEnd))
  const [requiresVitals, setRequiresVitals] = useState(true)
  const [requiresMedAdmin, setRequiresMedAdmin] = useState(false)

  const [submitting, setSubmitting] = useState(false)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [suggestedNurseAt, setSuggestedNurseAt] = useState<string | null>(null)

  const [selected, setSelected] = useState<NursingCareOrderDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const detailRef = useRef<HTMLDivElement>(null)

  const loadAll = async () => {
    const [pts, ords] = await Promise.all([
      listDoctorCareOrderPatients(),
      listDoctorCareOrders(),
    ])
    setPatients(pts)
    setOrders(ords)
    if (pts.length > 0) {
      setPatientId((prev) => prev || String(pts[0].patientId))
    }
  }

  useEffect(() => {
    let alive = true
    loadAll()
      .catch((err) => {
        if (alive) setMsg({ ok: false, text: errorMessage(t, err) })
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [t])

  const filteredOrders = useMemo(() => {
    if (filter === 'all') return orders
    if (filter === 'completed') return orders.filter((o) => o.status === 'Completed')
    if (filter === 'in_progress') return orders.filter((o) => o.status !== 'Completed' && o.checkInTime != null)
    return orders.filter((o) => o.status !== 'Completed' && o.checkInTime == null)
  }, [orders, filter])

  const handleOrderTypeChange = (nextType: string) => {
    setOrderType(nextType)
    if (nextType === 'Đo chỉ số sinh tồn') {
      setRequiresVitals(true)
    } else if (nextType === 'Hỗ trợ uống thuốc') {
      setRequiresMedAdmin(true)
    }
  }

  const handleStartChange = (nextStart: string) => {
    setScheduledStart(nextStart)
    setSuggestedNurseAt(null)
    if (nextStart) {
      const startDate = new Date(nextStart)
      if (!Number.isNaN(startDate.getTime())) {
        const endDate = new Date(scheduledEnd)
        if (Number.isNaN(endDate.getTime()) || endDate <= startDate) {
          setScheduledEnd(toDatetimeLocal(new Date(startDate.getTime() + 60 * 60_000)))
        }
      }
    }
  }

  const applyQuickDuration = (minutes: number) => {
    const startDate = new Date(scheduledStart)
    if (Number.isNaN(startDate.getTime())) return
    setScheduledEnd(toDatetimeLocal(new Date(startDate.getTime() + minutes * 60_000)))
    setSuggestedNurseAt(null)
  }

  const applySuggestedNurseSlot = () => {
    if (!suggestedNurseAt) return
    const nextStart = new Date(suggestedNurseAt)
    if (Number.isNaN(nextStart.getTime())) return
    const prevStart = new Date(scheduledStart)
    const prevEnd = new Date(scheduledEnd)
    const durationMs =
      !Number.isNaN(prevStart.getTime()) && !Number.isNaN(prevEnd.getTime()) && prevEnd > prevStart
        ? prevEnd.getTime() - prevStart.getTime()
        : 60 * 60_000
    setScheduledStart(toDatetimeLocal(nextStart))
    setScheduledEnd(toDatetimeLocal(new Date(nextStart.getTime() + durationMs)))
    setSuggestedNurseAt(null)
    setMsg(null)
  }

  const openDetail = async (id: number) => {
    setDetailLoading(true)
    try {
      const detail = await getDoctorCareOrderDetail(id)
      setSelected(detail)
      requestAnimationFrame(() => {
        detailRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
      })
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(t, err) })
    } finally {
      setDetailLoading(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)
    setSuggestedNurseAt(null)

    const pid = Number.parseInt(patientId, 10)
    if (!Number.isFinite(pid)) {
      setMsg({ ok: false, text: 'Vui lòng chọn bệnh nhân thuộc quyền phụ trách.' })
      return
    }
    if (!orderTitle.trim()) {
      setMsg({ ok: false, text: 'Vui lòng nhập tiêu đề y lệnh.' })
      return
    }
    if (!instructions.trim()) {
      setMsg({ ok: false, text: 'Vui lòng nhập hướng dẫn cho điều dưỡng.' })
      return
    }
    if (!scheduledStart || !scheduledEnd || new Date(scheduledEnd) <= new Date(scheduledStart)) {
      setMsg({ ok: false, text: 'Thời gian kết thúc phải sau thời gian bắt đầu.' })
      return
    }

    setSubmitting(true)
    try {
      const created = await createDoctorCareOrder({
        patientId: pid,
        orderTitle: orderTitle.trim(),
        orderType,
        instructions: instructions.trim(),
        scheduledStart: `${scheduledStart}:00`,
        scheduledEnd: `${scheduledEnd}:00`,
        requiresVitals,
        requiresMedAdmin,
      })
      setMsg({
        ok: true,
        text: `Đã tạo y lệnh và tự phân công ${formatNurseName(created.assignedNurseName)}.`,
      })
      setOrderTitle('')
      setInstructions('')
      const updatedOrders = await listDoctorCareOrders()
      setOrders(updatedOrders)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NO_AVAILABLE_NURSE') {
        const payload = err.payload as NextAvailablePayload | undefined
        if (payload?.nextAvailableInMinutes != null && payload?.nextAvailableAt) {
          setSuggestedNurseAt(payload.nextAvailableAt)
          setMsg({
            ok: false,
            text: `Hiện đã hết điều dưỡng rảnh. Dự kiến còn ${payload.nextAvailableInMinutes} phút nữa (từ ${formatTime(
              payload.nextAvailableAt,
            )}) sẽ có điều dưỡng trống.`,
          })
        } else {
          setMsg({ ok: false, text: 'Hiện chưa có điều dưỡng nào đang hoạt động trong hệ thống.' })
        }
      } else {
        setMsg({ ok: false, text: errorMessage(t, err) })
      }
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="dr-page">
      <div className="dr-orders-grid">
        {/* Left card: Create nursing care order */}
        <form className="dr-orders-card" onSubmit={handleSubmit}>
          <h3 className="dr-orders-card__title">Tạo y lệnh chăm sóc</h3>

          <div className="dr-orders-field">
            <label htmlFor="order-patient">Bệnh nhân</label>
            <select
              id="order-patient"
              className="dr-orders-select"
              value={patientId}
              onChange={(e) => setPatientId(e.target.value)}
            >
              {patients.length === 0 && <option value="">Chưa có bệnh nhân phụ trách</option>}
              {patients.map((p) => (
                <option key={p.patientId} value={p.patientId}>
                  {p.fullName} ({p.patientCode})
                </option>
              ))}
            </select>
          </div>

          <div className="dr-orders-field">
            <label htmlFor="order-title">Tiêu đề</label>
            <input
              id="order-title"
              className="dr-orders-input"
              value={orderTitle}
              onChange={(e) => setOrderTitle(e.target.value)}
              placeholder="Ví dụ: Đo chỉ số buổi tối"
              maxLength={200}
            />
          </div>

          <div className="dr-orders-field">
            <label htmlFor="order-type">Loại y lệnh</label>
            <select
              id="order-type"
              className="dr-orders-select"
              value={orderType}
              onChange={(e) => handleOrderTypeChange(e.target.value)}
            >
              {ORDER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div className="dr-orders-field">
            <label htmlFor="order-instructions">Hướng dẫn cho điều dưỡng</label>
            <textarea
              id="order-instructions"
              className="dr-orders-textarea"
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Hướng dẫn thực hiện..."
            />
          </div>

          <div className="dr-orders-time-grid">
            <div className="dr-orders-field">
              <label htmlFor="order-start">Bắt đầu</label>
              <input
                id="order-start"
                type="datetime-local"
                className="dr-orders-input"
                value={scheduledStart}
                onChange={(e) => handleStartChange(e.target.value)}
              />
            </div>
            <div className="dr-orders-field">
              <label htmlFor="order-end">Kết thúc</label>
              <input
                id="order-end"
                type="datetime-local"
                className="dr-orders-input"
                value={scheduledEnd}
                onChange={(e) => {
                  setScheduledEnd(e.target.value)
                  setSuggestedNurseAt(null)
                }}
              />
            </div>
          </div>

          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: -4 }}>
            {QUICK_ORDER_DURATIONS.map((opt) => (
              <button
                key={opt.minutes}
                type="button"
                className="dr-btn dr-btn--soft"
                style={{ height: 28, padding: '0 10px', fontSize: 12 }}
                onClick={() => applyQuickDuration(opt.minutes)}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="dr-orders-checks">
            <label className="dr-orders-check">
              <input
                type="checkbox"
                checked={requiresVitals}
                onChange={(e) => setRequiresVitals(e.target.checked)}
              />
              <span>Cần đo chỉ số sinh tồn</span>
            </label>
            <label className="dr-orders-check">
              <input
                type="checkbox"
                checked={requiresMedAdmin}
                onChange={(e) => setRequiresMedAdmin(e.target.checked)}
              />
              <span>Cần ghi nhận cho thuốc</span>
            </label>
          </div>

          <div className="dr-orders-hint">
            Hệ thống tự phân công điều dưỡng đang rảnh vào khung giờ này.
          </div>

          {msg && (
            <div className={`dr-orders-msg ${msg.ok ? 'dr-orders-msg--ok' : 'dr-orders-msg--err'}`}>
              <div>{msg.text}</div>
              {suggestedNurseAt && (
                <button
                  type="button"
                  className="dr-btn dr-btn--soft"
                  style={{ height: 30, padding: '0 12px', fontSize: 12, marginTop: 8 }}
                  onClick={applySuggestedNurseSlot}
                >
                  Áp dụng khung giờ trống {formatTime(suggestedNurseAt)}
                </button>
              )}
            </div>
          )}

          <button type="submit" className="dr-btn dr-orders-submit" disabled={submitting}>
            <span>+</span>
            <span>{submitting ? 'Đang tạo y lệnh...' : 'Tạo y lệnh'}</span>
          </button>
        </form>

        {/* Right column: Selected order detail (top when chosen) + Recent care orders table */}
        <div className="dr-orders-right">
          {selected && (
            <div ref={detailRef} className="dr-orders-card">
              <div className="dr-section__head">
                <h3 className="dr-orders-card__title">Chi tiết y lệnh: {selected.orderTitle}</h3>
                <button
                  type="button"
                  className="dr-btn dr-btn--soft"
                  style={{ height: 32, padding: '0 12px', fontSize: 13 }}
                  onClick={() => setSelected(null)}
                >
                  Đóng
                </button>
              </div>

              {detailLoading ? (
                <div className="dr-empty">{t('common.loading')}</div>
              ) : (
                <>
                  <div className="dr-orders-detail-grid">
                    <div>
                      <div className="dr-orders-detail-label">Bệnh nhân</div>
                      <div>
                        {selected.patientName} ({selected.patientCode})
                      </div>
                    </div>
                    <div>
                      <div className="dr-orders-detail-label">Điều dưỡng phụ trách</div>
                      <div>{formatNurseName(selected.assignedNurseName)}</div>
                    </div>
                    <div>
                      <div className="dr-orders-detail-label">Check-in</div>
                      <div>{formatDateTime(selected.checkInTime)}</div>
                    </div>
                    <div>
                      <div className="dr-orders-detail-label">Check-out</div>
                      <div>{formatDateTime(selected.checkOutTime)}</div>
                    </div>
                  </div>

                  <div className="dr-orders-field">
                    <div className="dr-orders-detail-label">Hướng dẫn của bác sĩ</div>
                    <div>{selected.instructions || '—'}</div>
                  </div>

                  <div className="dr-orders-field">
                    <div className="dr-orders-detail-label">Ghi chú kết quả điều dưỡng</div>
                    <div>{selected.resultNotes || 'Chưa có kết quả thực hiện.'}</div>
                  </div>

                  {selected.medicationAdminRecord && (
                    <div className="dr-orders-field">
                      <div className="dr-orders-detail-label">Thuốc đã cho uống</div>
                      <div>{selected.medicationAdminRecord}</div>
                    </div>
                  )}

                  {selected.vitals.length > 0 && (
                    <div className="dr-orders-field">
                      <div className="dr-orders-detail-label">
                        Chỉ số sinh tồn đã đo ({selected.vitals.length})
                      </div>
                      <div className="dr-orders-vitals-list">
                        {selected.vitals.map((v) => (
                          <div key={v.id} className="dr-orders-vital-item">
                            <strong>{formatDateTime(v.measuredAt)}</strong>
                            <span>Nhịp tim: {v.heartRate ?? '—'} bpm</span>
                            <span>SpO₂: {v.spo2 ?? '—'}%</span>
                            <span>
                              HA: {v.systolicBp ?? '—'}/{v.diastolicBp ?? '—'} mmHg
                            </span>
                            <span>T°: {v.temperature ?? '—'}°C</span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <div className="dr-orders-card">
            <div className="dr-section__head" style={{ flexWrap: 'wrap', gap: 8 }}>
              <h3 className="dr-orders-card__title">Y lệnh gần đây</h3>
              <span className="dr-foot">{filteredOrders.length} / {orders.length} y lệnh</span>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 10 }}>
              {(
                [
                  { key: 'all', label: 'Tất cả' },
                  { key: 'open', label: 'Đang mở' },
                  { key: 'in_progress', label: 'Đang thực hiện' },
                  { key: 'completed', label: 'Hoàn tất' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.key}
                  type="button"
                  className={filter === tab.key ? 'dr-btn' : 'dr-btn dr-btn--soft'}
                  style={{ height: 30, padding: '0 12px', fontSize: 12 }}
                  onClick={() => setFilter(tab.key)}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="dr-orders-table-box dr-table-wrap">
              <table className="dr-table">
                <thead>
                  <tr>
                    <th>Y lệnh</th>
                    <th>Bệnh nhân</th>
                    <th>Điều dưỡng</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {loading && (
                    <tr>
                      <td colSpan={4} className="dr-empty">
                        {t('common.loading')}
                      </td>
                    </tr>
                  )}
                  {!loading &&
                    filteredOrders.map((item) => {
                      const st = orderStatusMeta(item)
                      const active = selected?.id === item.id
                      return (
                        <tr
                          key={item.id}
                          onClick={() => openDetail(item.id)}
                          className={`dr-orders-row ${active ? 'dr-orders-row--active' : ''}`}
                        >
                          <td>
                            <div className="dr-orders-title-cell">{item.orderTitle}</div>
                            <div className="dr-orders-sub-cell">
                              {item.orderType} · {formatDateTime(item.scheduledStart)}
                            </div>
                          </td>
                          <td>
                            <div>{item.patientName}</div>
                            <div className="dr-orders-sub-cell">{item.patientCode}</div>
                          </td>
                          <td>{formatNurseName(item.assignedNurseName)}</td>
                          <td>
                            <span className={`dr-chip ${st.cls}`}>
                              <i />
                              {st.label}
                            </span>
                          </td>
                        </tr>
                      )
                    })}
                  {!loading && filteredOrders.length === 0 && (
                    <tr>
                      <td colSpan={4} className="dr-empty">
                        Chưa có y lệnh chăm sóc nào phù hợp.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

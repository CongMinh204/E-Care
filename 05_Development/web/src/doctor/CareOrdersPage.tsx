import { useEffect, useState } from 'react'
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
import { Chip, IconPlus } from '../staff/StaffUi'

const ORDER_TYPES = [
  'Đo chỉ số sinh tồn',
  'Tiêm',
  'Thay băng',
  'Hỗ trợ uống thuốc',
  'Khác',
]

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

function orderStatusBadge(item: NursingCareOrderItem): { label: string; tone: 'blue' | 'amber' | 'green' } {
  if (item.status === 'Completed') return { label: 'Hoàn tất', tone: 'green' }
  if (item.checkInTime) return { label: 'Đang thực hiện', tone: 'amber' }
  return { label: 'Đang mở', tone: 'blue' }
}

/** DR_TaoYLenh — Doctor creates nursing care orders & views recent orders (UC-58). */
export default function CareOrdersPage() {
  const { t } = useI18n()
  const [patients, setPatients] = useState<DoctorPatientOption[]>([])
  const [orders, setOrders] = useState<NursingCareOrderItem[]>([])
  const [loading, setLoading] = useState(true)

  const defaultStart = new Date(Date.now() + 30 * 60_000)
  const defaultEnd = new Date(defaultStart.getTime() + 45 * 60_000)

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

  const [selected, setSelected] = useState<NursingCareOrderDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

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

  const openDetail = async (id: number) => {
    setDetailLoading(true)
    try {
      const detail = await getDoctorCareOrderDetail(id)
      setSelected(detail)
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(t, err) })
    } finally {
      setDetailLoading(false)
    }
  }

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault()
    setMsg(null)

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
        text: `Đã tạo y lệnh và tự phân công điều dưỡng: ${created.assignedNurseName ?? 'Điều dưỡng trung tâm'}.`,
      })
      setOrderTitle('')
      setInstructions('')
      const updatedOrders = await listDoctorCareOrders()
      setOrders(updatedOrders)
    } catch (err) {
      if (err instanceof ApiError && err.code === 'NO_AVAILABLE_NURSE') {
        const payload = err.payload as NextAvailablePayload | undefined
        if (payload?.nextAvailableInMinutes != null && payload?.nextAvailableAt) {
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
    <div className="st-page">
      <div className="st-split">
        {/* Left: Create care order form */}
        <form className="st-card st-panel" onSubmit={handleSubmit}>
          <h3 style={{ margin: 0 }}>Tạo y lệnh chăm sóc</h3>

          <div className="st-field">
            <label htmlFor="order-patient">Bệnh nhân</label>
            <select
              id="order-patient"
              className="st-input"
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

          <div className="st-field">
            <label htmlFor="order-title">Tiêu đề</label>
            <input
              id="order-title"
              className="st-input"
              value={orderTitle}
              onChange={(e) => setOrderTitle(e.target.value)}
              placeholder="Ví dụ: Đo chỉ số buổi tối"
              maxLength={200}
            />
          </div>

          <div className="st-field">
            <label htmlFor="order-type">Loại y lệnh</label>
            <select
              id="order-type"
              className="st-input"
              value={orderType}
              onChange={(e) => setOrderType(e.target.value)}
            >
              {ORDER_TYPES.map((type) => (
                <option key={type} value={type}>
                  {type}
                </option>
              ))}
            </select>
          </div>

          <div className="st-field">
            <label htmlFor="order-instructions">Hướng dẫn cho điều dưỡng</label>
            <textarea
              id="order-instructions"
              className="st-input"
              rows={3}
              value={instructions}
              onChange={(e) => setInstructions(e.target.value)}
              placeholder="Mô tả chi tiết y lệnh, lưu ý chuyên môn..."
            />
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="st-field">
              <label htmlFor="order-start">Bắt đầu</label>
              <input
                id="order-start"
                type="datetime-local"
                className="st-input"
                value={scheduledStart}
                onChange={(e) => setScheduledStart(e.target.value)}
              />
            </div>
            <div className="st-field">
              <label htmlFor="order-end">Kết thúc</label>
              <input
                id="order-end"
                type="datetime-local"
                className="st-input"
                value={scheduledEnd}
                onChange={(e) => setScheduledEnd(e.target.value)}
              />
            </div>
          </div>

          <label className="st-check">
            <input
              type="checkbox"
              checked={requiresVitals}
              onChange={(e) => setRequiresVitals(e.target.checked)}
            />
            Cần đo chỉ số sinh tồn
          </label>

          <label className="st-check">
            <input
              type="checkbox"
              checked={requiresMedAdmin}
              onChange={(e) => setRequiresMedAdmin(e.target.checked)}
            />
            Cần ghi nhận cho thuốc
          </label>

          <div
            style={{
              background: '#eff6ff',
              border: '1px solid #bfdbfe',
              color: '#1e40af',
              borderRadius: 8,
              padding: '8px 10px',
              fontSize: 13,
            }}
          >
            Hệ thống tự phân công điều dưỡng đang rảnh vào khung giờ này.
          </div>

          {msg && (
            <div className={`st-msg ${msg.ok ? 'st-msg--ok' : 'st-msg--err'}`}>{msg.text}</div>
          )}

          <button type="submit" className="st-btn st-btn--block" disabled={submitting}>
            <IconPlus /> {submitting ? 'Đang tạo y lệnh...' : 'Tạo y lệnh'}
          </button>
        </form>

        {/* Right: Recent care orders table + detail */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="st-card st-table-wrap">
            <div style={{ padding: '14px 16px', borderBottom: '1px solid #e2e8f0' }}>
              <h3 style={{ margin: 0 }}>Y lệnh gần đây</h3>
            </div>
            <table className="st-table">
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
                    <td colSpan={4} className="st-empty">
                      {t('common.loading')}
                    </td>
                  </tr>
                )}
                {!loading &&
                  orders.map((item) => {
                    const badge = orderStatusBadge(item)
                    return (
                      <tr
                        key={item.id}
                        onClick={() => openDetail(item.id)}
                        style={{
                          cursor: 'pointer',
                          backgroundColor: selected?.id === item.id ? '#eff6ff' : undefined,
                        }}
                      >
                        <td>
                          <div style={{ fontWeight: 600 }}>{item.orderTitle}</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>
                            {item.orderType} · {formatDateTime(item.scheduledStart)}
                          </div>
                        </td>
                        <td>
                          <div>{item.patientName}</div>
                          <div style={{ fontSize: 12, color: '#64748b' }}>{item.patientCode}</div>
                        </td>
                        <td>{item.assignedNurseName ?? '—'}</td>
                        <td>
                          <Chip tone={badge.tone}>{badge.label}</Chip>
                        </td>
                      </tr>
                    )
                  })}
                {!loading && orders.length === 0 && (
                  <tr>
                    <td colSpan={4} className="st-empty">
                      Chưa có y lệnh chăm sóc nào.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          {selected && (
            <div className="st-card" style={{ padding: 16, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 style={{ margin: 0 }}>Kết quả thực hiện: {selected.orderTitle}</h3>
                <button type="button" className="st-link" onClick={() => setSelected(null)}>
                  Đóng
                </button>
              </div>
              {detailLoading ? (
                <div>{t('common.loading')}</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8, fontSize: 14 }}>
                  <div>
                    <strong>Bệnh nhân:</strong> {selected.patientName} ({selected.patientCode})
                  </div>
                  <div>
                    <strong>Điều dưỡng:</strong> {selected.assignedNurseName ?? '—'}
                  </div>
                  <div>
                    <strong>Hướng dẫn:</strong> {selected.instructions}
                  </div>
                  <div>
                    <strong>Check-in / Check-out:</strong> {formatDateTime(selected.checkInTime)} /{' '}
                    {formatDateTime(selected.checkOutTime)}
                  </div>
                  <div>
                    <strong>Ghi chú kết quả:</strong> {selected.resultNotes || 'Chưa có'}
                  </div>
                  {selected.medicationAdminRecord && (
                    <div>
                      <strong>Thuốc đã cho uống:</strong> {selected.medicationAdminRecord}
                    </div>
                  )}
                  {selected.vitals.length > 0 && (
                    <div>
                      <strong>Chỉ số sinh tồn đã đo:</strong>
                      <ul style={{ margin: '6px 0 0 18px', padding: 0 }}>
                        {selected.vitals.map((v) => (
                          <li key={v.id}>
                            {formatDateTime(v.measuredAt)}: Nhịp tim {v.heartRate ?? '—'} bpm, SpO₂{' '}
                            {v.spo2 ?? '—'}%, HA {v.systolicBp ?? '—'}/{v.diastolicBp ?? '—'} mmHg,
                            Nhiệt độ {v.temperature ?? '—'}°C
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { fetchMedicalRecord } from '../api/doctor/medicalRecord'
import { fetchMedicationAdherence, fetchPrescriptions, stopPrescription } from '../api/doctor/prescription'
import { errorMessage, useI18n } from '../i18n/context'
import type { AppointmentSummary, MedicationAdherence, Prescription } from '../types/clinical'
import { getPrescriptionErrorMessage } from './clinicalErrors'
import { IconCheck } from './DoctorUi'
import { formatClinicDate } from './patientList'
import { PrescriptionDetailsDialog } from './PrescriptionDetailsDialog'
import { PrescriptionEditDialog } from './PrescriptionEditDialog'
import { currentPrescriptionItems } from './prescriptionItems'
import { PrescriptionMedicines } from './PrescriptionMedicines'
import { getAdherenceRange, splitPrescriptions } from './prescriptionView'
import type { AdherencePeriod } from './prescriptionView'

interface Props {
  patientId: string
}

function PrescriptionState({ status }: { status: string }) {
  const label = status === 'Active' ? 'Đang dùng' : status === 'Completed' ? 'Đã hoàn thành'
    : status === 'Cancelled' ? 'Đã dừng' : status
  return <span className={`dr-rx-badge dr-rx-badge--${status.toLowerCase()}`}>{label}</span>
}

function AppointmentLink({ id, appointments }: { id: number; appointments: AppointmentSummary[] }) {
  const appointment = appointments.find(row => row.appointmentId === id)
  return <Link className="dr-rx-visit" to={`/doctor/appointments/${id}`}>
    Buổi khám {appointment ? formatClinicDate(appointment.scheduledStart) : `#${id}`} ↗
  </Link>
}

/** Keep patient-scoped requests, dialogs and drafts isolated when the route changes. */
export default function PrescriptionTab({ patientId }: Props) {
  return <PrescriptionContent key={patientId} patientId={patientId} />
}

function PrescriptionContent({ patientId }: Props) {
  const { t } = useI18n()
  const listVersion = useRef(0)
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
  const [listLoading, setListLoading] = useState(true)
  const [listError, setListError] = useState<unknown>(null)
  const [listRetry, setListRetry] = useState(0)
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([])
  const [appointmentError, setAppointmentError] = useState<unknown>(null)
  const [appointmentRetry, setAppointmentRetry] = useState(0)
  const [expanded, setExpanded] = useState<Set<number> | null>(null)
  const [period, setPeriod] = useState<AdherencePeriod>('30d')
  const [statsRetry, setStatsRetry] = useState(0)
  const [stats, setStats] = useState<{ key: string; data?: MedicationAdherence; error?: unknown } | null>(null)
  const [editing, setEditing] = useState<number | null>(null)
  const [viewing, setViewing] = useState<number | null>(null)
  const [stopping, setStopping] = useState<Prescription | null>(null)
  const [success, setSuccess] = useState('')
  const [today] = useState(() => getAdherenceRange('7d', new Date()).to.slice(0, 10))
  const statsKey = `${period}:${statsRetry}`

  useEffect(() => {
    let active = true
    const version = ++listVersion.current
    fetchPrescriptions(patientId).then(data => {
      if (!active || version !== listVersion.current) return
      setPrescriptions(data)
      setListError(null)
      setExpanded(previous => previous ?? new Set(splitPrescriptions(data).active.slice(0, 1).map(row => row.prescriptionId)))
    }).catch(err => {
      if (active && version === listVersion.current) setListError(err)
    }).finally(() => {
      if (active && version === listVersion.current) setListLoading(false)
    })
    return () => { active = false }
  }, [patientId, listRetry])

  useEffect(() => {
    let active = true
    const range = getAdherenceRange(period, new Date())
    fetchMedicationAdherence(patientId, range.from, range.to, range.allTime)
      .then(data => { if (active) setStats({ key: statsKey, data }) })
      .catch(error => { if (active) setStats({ key: statsKey, error }) })
    return () => { active = false }
  }, [patientId, period, statsKey])

  useEffect(() => {
    let active = true
    fetchMedicalRecord(patientId).then(data => {
      if (active) { setAppointments(data.appointments); setAppointmentError(null) }
    }).catch(err => {
      if (!active) return
      setAppointmentError(err instanceof ApiError && err.status === 404 ? null : err)
    })
    return () => { active = false }
  }, [patientId, appointmentRetry])

  function applyPrescription(updated: Prescription) {
    listVersion.current++
    setPrescriptions(previous => previous.map(row => row.prescriptionId === updated.prescriptionId ? updated : row))
    setListRetry(value => value + 1)
    setStatsRetry(value => value + 1)
  }

  const { active, history } = splitPrescriptions(prescriptions)
  const currentStats = stats?.key === statsKey ? stats : null
  const adherence = currentStats?.data
  const hasCompletedDoses = Boolean(adherence && adherence.takenDoses + adherence.missedDoses > 0)

  return <div className="dr-rx-page">
    {success && <p className="dr-rx-success" role="status"><IconCheck />{success}</p>}
    <section className="dr-card dr-rx-adherence" aria-labelledby="rx-adherence-title">
      <div className="dr-rx-heading-row">
        <h3 id="rx-adherence-title">Tuân thủ dùng thuốc</h3>
        <div className="dr-rx-ranges" role="group" aria-label="Khoảng thời gian thống kê">
          {([['7d', '7 ngày'], ['30d', '30 ngày'], ['all', 'Tất cả']] as const).map(([value, label]) =>
            <button key={value} type="button" aria-pressed={period === value} onClick={() => setPeriod(value)}>
              {label}</button>)}
        </div>
      </div>
      {!currentStats ? <p className="dr-rx-muted">Đang tải thống kê...</p> : currentStats.error ? (
        <div className="dr-rx-error" role="alert">
          <p>Không tải được thống kê. {errorMessage(t, currentStats.error)}</p>
          <button type="button" className="dr-btn dr-btn--soft"
            onClick={() => setStatsRetry(value => value + 1)}>Thử lại thống kê</button>
        </div>
      ) : adherence && <>
        <p className="dr-rx-range-note">{formatClinicDate(adherence.from)} – {formatClinicDate(adherence.to)}
          {' · Tính theo ngày dự kiến uống'}</p>
        <div className="dr-rx-stats">
          <div className="dr-rx-stat dr-rx-stat--rate"><small>Tỷ lệ tuân thủ</small>
            <strong>{hasCompletedDoses ? `${adherence.adherenceRate}%` : '—'}</strong>
            {!hasCompletedDoses && <small>Chưa có dữ liệu</small>}</div>
          <div className="dr-rx-stat"><small>Tổng lượt dùng thuốc</small><strong>{adherence.totalDoses}</strong></div>
          <div className="dr-rx-stat dr-rx-stat--taken"><small>Đã uống</small><strong>{adherence.takenDoses}</strong></div>
          <div className="dr-rx-stat dr-rx-stat--missed"><small>Bỏ lỡ</small><strong>{adherence.missedDoses}</strong></div>
          <div className="dr-rx-stat"><small>Chờ uống</small><strong>{adherence.pendingDoses}</strong></div>
        </div>
      </>}
    </section>

    {listLoading ? <p className="dr-card dr-section">Đang tải đơn thuốc...</p> : listError ? (
      <div className="dr-card dr-section dr-rx-error" role="alert">
        <p>Không tải được danh sách đơn thuốc. {errorMessage(t, listError)}</p>
        <button type="button" className="dr-btn dr-btn--soft" onClick={() => {
          setListLoading(true); setListRetry(value => value + 1)
        }}>Thử lại danh sách</button>
      </div>
    ) : <>
      {appointmentError && <div className="dr-rx-metadata-error" role="status">
        Chưa tải được ngày buổi khám; bạn vẫn có thể xem đơn theo mã buổi khám.
        <button type="button" className="dr-link-btn" onClick={() => setAppointmentRetry(value => value + 1)}>
          Thử lại ngày buổi khám</button>
      </div>}
      <section aria-labelledby="rx-active-title">
        <div className="dr-rx-heading-row dr-rx-group-head">
          <h3 id="rx-active-title">Các đơn đang dùng <span className="dr-rx-count">{active.length}</span></h3>
          <span className="dr-rx-muted">Hiển thị theo từng đơn</span>
        </div>
        {active.length === 0 ? <div className="dr-card dr-empty">Không có đơn thuốc đang dùng.</div>
          : active.map(prescription => {
            const items = currentPrescriptionItems(prescription.items)
            const open = expanded?.has(prescription.prescriptionId) ?? false
            return <article className="dr-card dr-rx-card" key={prescription.prescriptionId}>
              <div className="dr-rx-card-head">
                <div><div className="dr-rx-card-title">
                  <h4>Đơn #{prescription.prescriptionId}</h4><PrescriptionState status={prescription.status} />
                </div><p className="dr-rx-muted">
                  {prescription.diagnosis ? `${prescription.diagnosis} · ` : ''}
                  Bắt đầu {formatClinicDate(prescription.startDate)}</p></div>
                <div className="dr-rx-card-actions">
                  <AppointmentLink id={prescription.appointmentId} appointments={appointments} />
                  <button type="button" className="dr-btn dr-btn--soft dr-btn--sm"
                    onClick={() => { setSuccess(''); setEditing(prescription.prescriptionId) }}>Sửa đơn</button>
                  <button type="button" className="dr-btn dr-rx-stop dr-btn--sm"
                    onClick={() => { setSuccess(''); setStopping(prescription) }}>Dừng đơn</button>
                  <button type="button" className="dr-rx-toggle" aria-expanded={open}
                    aria-controls={`rx-items-${prescription.prescriptionId}`}
                    aria-label={`${open ? 'Thu gọn' : 'Mở danh sách thuốc'} đơn #${prescription.prescriptionId}`}
                    onClick={() => setExpanded(previous => {
                      const next = new Set(previous)
                      if (next.has(prescription.prescriptionId)) next.delete(prescription.prescriptionId)
                      else next.add(prescription.prescriptionId)
                      return next
                    })}><svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg></button>
                </div>
              </div>
              <div id={`rx-items-${prescription.prescriptionId}`} hidden={!open}>
                <PrescriptionMedicines items={items} startDate={prescription.startDate} today={today} />
                <div className="dr-rx-card-foot"><span>{prescription.doctorName || 'Chưa ghi nhận bác sĩ kê đơn'}</span>
                  {prescription.items.some(item => item.current === false) && <button type="button" className="dr-link-btn"
                    onClick={() => setViewing(prescription.prescriptionId)}>Thuốc đã thay thế hoặc bỏ</button>}
                </div>
              </div>
            </article>
          })}
      </section>
      <section className="dr-card dr-rx-history" aria-labelledby="rx-history-title">
        <div className="dr-rx-heading-row">
          <h3 id="rx-history-title">Lịch sử đơn thuốc <span className="dr-rx-count">{history.length}</span></h3>
          <span className="dr-rx-muted">Ngày bắt đầu mới nhất trước</span>
        </div>
        <div className="dr-table-wrap"><table className="dr-table">
          <thead><tr><th>Đơn thuốc</th><th>Ngày bắt đầu</th><th>Buổi khám</th><th>Thuốc</th><th>Trạng thái</th><th></th></tr></thead>
          <tbody>{history.map(prescription => <tr key={prescription.prescriptionId}>
            <td><strong>#{prescription.prescriptionId}</strong></td>
            <td>{formatClinicDate(prescription.startDate)}</td>
            <td><AppointmentLink id={prescription.appointmentId} appointments={appointments} /></td>
            <td>{currentPrescriptionItems(prescription.items).length}</td>
            <td><PrescriptionState status={prescription.status} /></td>
            <td><button type="button" className="dr-link-btn"
              onClick={() => setViewing(prescription.prescriptionId)}>Xem chi tiết →</button></td>
          </tr>)}
            {history.length === 0 && <tr><td colSpan={6} className="dr-empty">Chưa có lịch sử đơn thuốc.</td></tr>}
          </tbody>
        </table></div>
      </section>
    </>}

    {editing !== null && <PrescriptionEditDialog key={editing} patientId={patientId} prescriptionId={editing}
      onClose={() => { setEditing(null); setListRetry(value => value + 1) }}
      onSaved={updated => {
        applyPrescription(updated); setEditing(null); setSuccess('Đã cập nhật đơn thuốc.')
        setExpanded(previous => new Set(previous).add(updated.prescriptionId))
      }} />}
    {viewing !== null && <PrescriptionDetailsDialog key={viewing} patientId={patientId} prescriptionId={viewing}
      appointments={appointments} onClose={() => setViewing(null)} />}
    {stopping && <StopPrescriptionDialog key={stopping.prescriptionId} prescription={stopping}
      onStart={() => { listVersion.current++ }} onClose={() => setStopping(null)}
      onStopped={updated => {
        applyPrescription(updated); setStopping(null)
        setSuccess('Đã dừng đơn thuốc và hủy các cữ chờ uống trong tương lai.')
      }} />}
  </div>
}

function StopPrescriptionDialog({ prescription, onStart, onClose, onStopped }: {
  prescription: Prescription
  onStart: () => void
  onClose: () => void
  onStopped: (prescription: Prescription) => void
}) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const alive = useRef(true)
  const pending = useRef(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    alive.current = true
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    return () => {
      alive.current = false
      element?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  async function stop() {
    if (pending.current) return
    pending.current = true
    setBusy(true)
    setError('')
    onStart()
    try {
      const updated = await stopPrescription(prescription.prescriptionId)
      if (alive.current) onStopped(updated)
    } catch (err) {
      if (alive.current) setError(getPrescriptionErrorMessage(err) ?? errorMessage(t, err))
    } finally {
      pending.current = false
      if (alive.current) setBusy(false)
    }
  }

  return <dialog ref={dialog} className="dr-modal dr-rx-dialog dr-rx-stop-dialog" aria-labelledby="rx-stop-title"
    onCancel={event => { event.preventDefault(); if (!pending.current) onClose() }}>
    <div className="dr-rx-dialog-head"><h2 id="rx-stop-title">Dừng đơn #{prescription.prescriptionId}?</h2>
      <button type="button" className="dr-modal__close" aria-label="Đóng xác nhận" disabled={busy} onClick={onClose}>×</button></div>
    <p>Các cữ chờ uống trong tương lai của đơn này sẽ bị hủy. Các cữ đã uống và bỏ lỡ vẫn được giữ trong lịch sử.</p>
    {error && <p role="alert" className="dr-rx-error">{error}</p>}
    <div className="dr-rx-dialog-actions">
      <button type="button" className="dr-btn dr-btn--soft" disabled={busy} onClick={onClose}>Quay lại</button>
      <button type="button" className="dr-btn dr-btn--danger" disabled={busy} onClick={stop}>
        {busy ? 'Đang dừng...' : 'Xác nhận dừng đơn'}</button>
    </div>
  </dialog>
}

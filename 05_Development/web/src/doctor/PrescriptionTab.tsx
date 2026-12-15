import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { fetchMedicalRecord } from '../api/doctor/medicalRecord'
import { fetchMedicationAdherence, fetchPrescriptions, stopPrescription } from '../api/doctor/prescription'
import { errorMessage } from '../i18n/errors'
import type { AppointmentSummary, MedicationAdherence, PatientProfile, Prescription } from '../types/clinical'
import { getPrescriptionErrorMessage } from './clinicalErrors'
import { IconCheck } from './DoctorUi'
import { formatClinicDate } from './patientList'
import { PrescriptionDetailsDialog } from './PrescriptionDetailsDialog'
import { PrescriptionCreateForm } from './PrescriptionCreateForm'
import { currentPrescriptionItems } from './prescriptionItems'
import { PrescriptionMedicines } from './PrescriptionMedicines'
import { getAdherenceRange, splitPrescriptions } from './prescriptionView'
import type { AdherencePeriod } from './prescriptionView'

interface Props {
  patientId: string
  profile: PatientProfile | null
}

function PrescriptionState({ status }: { status: string }) {
  const label = status === 'Active' ? 'Đang dùng' : status === 'Completed' ? 'Đã hoàn thành'
    : status === 'Cancelled' ? 'Đã dừng' : status
  return <span className={`dr-rx-badge dr-rx-badge--${status.toLowerCase()}`}>{label}</span>
}

function AppointmentLink({ id, appointments }: { id?: number | null; appointments: AppointmentSummary[] }) {
  if (id == null) return null
  const appointment = appointments.find(row => row.appointmentId === id)
  return <Link className="dr-rx-visit" to={`/doctor/appointments/${id}`}>
    Buổi khám {appointment ? formatClinicDate(appointment.scheduledStart) : `#${id}`} ↗
  </Link>
}

/** Keep patient-scoped requests, dialogs and drafts isolated when the route changes. */
export default function PrescriptionTab({ patientId, profile }: Props) {
  return <PrescriptionContent key={patientId} patientId={patientId} profile={profile} />
}

function PrescriptionContent({ patientId, profile }: Props) {
  const listVersion = useRef(0)
  const requestsPending = useRef(0)
  const mutationPending = useRef(false)
  const unavailablePrescription = useRef<number | null>(null)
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
  const [mutationBusy, setMutationBusyState] = useState(false)
  const [historyOpen, setHistoryOpen] = useState(false)
  const [viewing, setViewing] = useState<number | null>(null)
  const [stopping, setStopping] = useState<Prescription | null>(null)
  const [success, setSuccess] = useState('')
  // Keep the last report visible during a background refresh of the same period.
  const statsKey = period

  function setMutationBusy(value: boolean) {
    mutationPending.current = value
    setMutationBusyState(value)
  }

  useEffect(() => {
    function refresh() {
      if (document.visibilityState !== 'visible' || mutationPending.current || requestsPending.current > 0) return
      setListRetry(value => value + 1)
      setStatsRetry(value => value + 1)
    }
    const timer = window.setInterval(refresh, 30000)
    window.addEventListener('focus', refresh)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('focus', refresh)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [])

  useEffect(() => {
    let active = true
    const version = ++listVersion.current
    requestsPending.current++
    fetchPrescriptions(patientId).then(data => {
      if (!active || version !== listVersion.current) return
      setPrescriptions(data)
      setListError(null)
      if (unavailablePrescription.current !== null) {
        const order = data.find(row => row.prescriptionId === unavailablePrescription.current)
        setSuccess(order?.status === 'Cancelled' ? 'Đơn thuốc này đã được dừng.' : 'Đơn thuốc này không còn đang dùng.')
        unavailablePrescription.current = null
      }
      setExpanded(previous => previous ?? new Set(splitPrescriptions(data).active.slice(0, 1).map(row => row.prescriptionId)))
    }).catch(err => {
      if (active && version === listVersion.current) setListError(err)
    }).finally(() => {
      requestsPending.current--
      if (active && version === listVersion.current) setListLoading(false)
    })
    return () => { active = false }
  }, [patientId, listRetry])

  useEffect(() => {
    let active = true
    requestsPending.current++
    const range = getAdherenceRange(period, new Date())
    fetchMedicationAdherence(patientId, range.from, range.to, range.allTime)
      .then(data => { if (active) setStats({ key: statsKey, data }) })
      .catch(error => { if (active) setStats({ key: statsKey, error }) })
      .finally(() => { requestsPending.current-- })
    return () => { active = false }
  }, [patientId, period, statsKey, statsRetry])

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
    setPrescriptions(previous => [updated, ...previous.filter(row => row.prescriptionId !== updated.prescriptionId)])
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
          <p>Không tải được thống kê. {errorMessage(currentStats.error)}</p>
          <button type="button" className="dr-btn dr-btn--soft"
            onClick={() => setStatsRetry(value => value + 1)}>Thử lại thống kê</button>
        </div>
      ) : adherence && <>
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

    <div className="dr-rx-workspace"><div className="dr-rx-courses">
    {listLoading ? <p className="dr-card dr-section">Đang tải đơn thuốc...</p> : listError ? (
      <div className="dr-card dr-section dr-rx-error" role="alert">
        <p>Không tải được danh sách đơn thuốc. {errorMessage(listError)}</p>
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
                  <button type="button" className="dr-btn dr-rx-stop dr-btn--sm" disabled={mutationBusy}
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
                <PrescriptionMedicines items={items} />
                <div className="dr-rx-card-foot"><span>{prescription.doctorName || 'Chưa ghi nhận bác sĩ kê đơn'}</span></div>
              </div>
            </article>
          })}
      </section>
      <details open={historyOpen} onToggle={e => setHistoryOpen(e.currentTarget.open)} className="dr-card dr-rx-history" aria-labelledby="rx-history-title">
        <summary className="dr-rx-heading-row">
          <h3 id="rx-history-title">Lịch sử đơn thuốc <span className="dr-rx-count">{history.length}</span></h3>
          <span className="dr-rx-muted">{historyOpen ? 'Thu gọn' : 'Mở lịch sử'}</span>
        </summary>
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
      </details>
    </>}

    </div><PrescriptionCreateForm patientId={patientId} profile={profile} disabled={mutationBusy}
      onBusy={setMutationBusy} onCreated={created => {
        applyPrescription(created); setSuccess('Đã kê đơn mới.');
        setExpanded(previous => new Set(previous).add(created.prescriptionId))
      }} /></div>
    {viewing !== null && <PrescriptionDetailsDialog key={viewing} patientId={patientId} prescriptionId={viewing}
      appointments={appointments} onClose={() => setViewing(null)} />}
    {stopping && <StopPrescriptionDialog key={stopping.prescriptionId} prescription={stopping}
      onStart={() => { listVersion.current++; setMutationBusy(true) }} onClose={() => { setStopping(null); setMutationBusy(false) }}
      onFinish={() => setMutationBusy(false)}
      onUnavailable={() => {
        unavailablePrescription.current = stopping.prescriptionId
        listVersion.current++
        setStopping(null); setMutationBusy(false); setHistoryOpen(true)
        setSuccess('Trạng thái đơn thuốc đã thay đổi. Đang cập nhật danh sách.')
        setListRetry(value => value + 1)
        setStatsRetry(value => value + 1)
      }}
      onStopped={updated => {
        applyPrescription(updated); setStopping(null); setMutationBusy(false); setHistoryOpen(true)
        setSuccess('Đã dừng đơn thuốc và hủy các cữ chờ uống trong tương lai.')
      }} />}
  </div>
}

function StopPrescriptionDialog({ prescription, onStart, onClose, onStopped, onFinish, onUnavailable }: {
  prescription: Prescription
  onStart: () => void
  onFinish: () => void
  onClose: () => void
  onStopped: (prescription: Prescription) => void
  onUnavailable: () => void
}) {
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
      if (alive.current) {
        if (err instanceof ApiError && err.code === 'PRESCRIPTION_NOT_ACTIVE') onUnavailable()
        else setError(getPrescriptionErrorMessage(err) ?? errorMessage(err))
      }
    } finally {
      pending.current = false
      if (alive.current) { setBusy(false); onFinish() }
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

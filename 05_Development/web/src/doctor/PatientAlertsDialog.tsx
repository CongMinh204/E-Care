import { useEffect, useRef, useState } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { fetchPatientAlerts } from '../api/doctor/patients'
import type { DoctorPatientSummary } from '../api/doctor/patients'
import type { DoctorAlert } from '../api/doctor/doctorApi'
import { errorMessage, useI18n } from '../i18n/context'
import { formatClinicDate } from './patientList'

interface Props {
  patient: DoctorPatientSummary
  onClose: () => void
}

export function PatientAlertsDialog({ patient, onClose }: Props) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const location = useLocation()
  const dialog = useRef<HTMLDialogElement>(null)
  const [alerts, setAlerts] = useState<DoctorAlert[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)

  useEffect(() => {
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    return () => {
      element?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (document.hidden || pending) return
      pending = true
      try {
        const data = await fetchPatientAlerts(String(patient.patientId))
        if (!active) return
        setAlerts(data)
        setError('')
      } catch (err) {
        if (!active) return
        setAlerts([])
        setError(errorMessage(t, err))
      } finally {
        pending = false
        if (active) setLoading(false)
      }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, 10_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [patient.patientId, retry, t])

  return (
    <dialog ref={dialog} className="dr-modal dr-pl-alert-dialog" aria-labelledby="patient-alerts-title"
      onCancel={event => { event.preventDefault(); onClose() }}
      onClick={event => {
        if (event.target !== event.currentTarget) return
        const rect = event.currentTarget.getBoundingClientRect()
        if (event.clientX < rect.left || event.clientX > rect.right
          || event.clientY < rect.top || event.clientY > rect.bottom) onClose()
      }}>
      <div className="dr-pl-dialog-header">
        <h2 id="patient-alerts-title">Cảnh báo chưa giải quyết — {patient.fullName || 'Bệnh nhân'}</h2>
        <button type="button" className="dr-modal__close" aria-label="Đóng" onClick={onClose}>×</button>
      </div>
      {loading ? <p className="dr-muted">Đang tải cảnh báo...</p> : error ? (
        <div role="alert">
          <p className="dr-danger">Không tải được cảnh báo. {error}</p>
          <button type="button" className="dr-btn dr-btn--soft"
            onClick={() => { setLoading(true); setRetry(value => value + 1) }}>Thử lại</button>
        </div>
      ) : alerts.length === 0 ? <p className="dr-muted">Không còn cảnh báo chưa giải quyết.</p> : (
        <div>
          {alerts.map(alert => (
            <div className="dr-pl-event" key={alert.id}>
              <div className="dr-pl-event-header">
                <strong>{alert.title}</strong>
                <span className={`dr-pl-event-severity dr-pl-event-severity--${alert.severity.toLowerCase()}`}>
                  {alert.severity === 'CRITICAL' ? 'Nghiêm trọng' : 'Cần chú ý'}
                </span>
              </div>
              <div className="dr-pl-event-bottom">
                <div className="dr-pl-event-meta">
                  <span>{formatClinicDate(alert.at, true)}</span>
                  <span className="dr-pl-event-state">{alert.status === 'OPEN' ? 'Đang mở' : 'Đã xác nhận'}</span>
                </div>
                <button type="button" className="dr-btn dr-btn--soft dr-btn--sm"
                  onClick={() => navigate(`/doctor/alerts?patientId=${patient.patientId}&alertId=${alert.id}`,
                    { state: { from: location.pathname + location.search, listState: location.state } })}>Xem và xử lý →</button>
              </div>
            </div>
          ))}
        </div>
      )}
    </dialog>
  )
}

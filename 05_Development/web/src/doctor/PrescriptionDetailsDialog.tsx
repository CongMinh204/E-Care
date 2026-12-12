import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { ApiError } from '../api/client'
import { fetchPrescription } from '../api/doctor/prescription'
import { errorMessage, useI18n } from '../i18n/context'
import type { AppointmentSummary, Prescription } from '../types/clinical'
import { formatClinicDate } from './patientList'
import { currentPrescriptionItems } from './prescriptionItems'
import { PrescriptionMedicines } from './PrescriptionMedicines'

interface Props {
  patientId: string
  prescriptionId: number
  appointments: AppointmentSummary[]
  onClose: () => void
}

export function PrescriptionDetailsDialog({ patientId, prescriptionId, appointments, onClose }: Props) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const [prescription, setPrescription] = useState<Prescription | null>(null)
  const [error, setError] = useState<unknown>(null)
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
    fetchPrescription(prescriptionId).then(data => {
      if (!active) return
      if (data.prescriptionId !== prescriptionId || String(data.patientId) !== patientId) {
        setError(new ApiError(404, 'NOT_FOUND'))
        return
      }
      setPrescription(data)
      setError(null)
    }).catch(err => { if (active) setError(err) })
    return () => { active = false }
  }, [patientId, prescriptionId, retry])

  const appointment = appointments.find(row => row.appointmentId === prescription?.appointmentId)
  const historical = prescription?.items.filter(item => item.current === false) ?? []
  const label = prescription?.status === 'Completed' ? 'Đã hoàn thành'
    : prescription?.status === 'Cancelled' ? 'Đã dừng' : prescription?.status === 'Active' ? 'Đang dùng' : prescription?.status

  return <dialog ref={dialog} className="dr-modal dr-rx-dialog dr-rx-detail-dialog"
    aria-labelledby="rx-detail-title" onCancel={event => { event.preventDefault(); onClose() }}>
    <div className="dr-rx-dialog-head"><div>
      <h2 id="rx-detail-title">Đơn #{prescriptionId}</h2>
      {prescription && <p className="dr-rx-muted">{label} · Chỉ xem</p>}
    </div><button type="button" className="dr-modal__close" aria-label="Đóng chi tiết đơn" onClick={onClose}>×</button></div>
    {error ? <div role="alert" className="dr-rx-error">
      <p>Không tải được chi tiết đơn thuốc. {errorMessage(t, error)}</p>
      <button type="button" className="dr-btn dr-btn--soft" onClick={() => {
        setError(null); setRetry(value => value + 1)
      }}>Thử lại chi tiết</button>
    </div> : !prescription ? <p>Đang tải chi tiết đơn thuốc...</p> : <>
      <dl className="dr-rx-detail-meta">
        <div><dt>Buổi khám</dt><dd><Link to={`/doctor/appointments/${prescription.appointmentId}`}>
          {appointment ? formatClinicDate(appointment.scheduledStart) : `Buổi khám #${prescription.appointmentId}`} ↗
        </Link></dd></div>
        <div><dt>Bác sĩ kê đơn</dt><dd>{prescription.doctorName || 'Chưa ghi nhận'}</dd></div>
        <div><dt>Ngày bắt đầu</dt><dd>{formatClinicDate(prescription.startDate)}</dd></div>
        <div><dt>Ngày kết thúc của đơn</dt><dd>{prescription.endDate ? formatClinicDate(prescription.endDate) : 'Không đặt'}</dd></div>
        <div className="dr-rx-field--wide"><dt>Chẩn đoán</dt><dd>{prescription.diagnosis || 'Chưa ghi nhận'}</dd></div>
      </dl>
      <PrescriptionMedicines items={currentPrescriptionItems(prescription.items)} startDate={prescription.startDate} />
      {historical.length > 0 && <details className="dr-rx-versions">
        <summary>Thuốc đã thay thế hoặc bỏ ({historical.length})</summary>
        <PrescriptionMedicines items={historical} />
      </details>}
      {prescription.notes && <p className="dr-rx-detail-note"><strong>Ghi chú:</strong> {prescription.notes}</p>}
    </>}
    <div className="dr-rx-dialog-actions"><button type="button" className="dr-btn" onClick={onClose}>Đóng</button></div>
  </dialog>
}

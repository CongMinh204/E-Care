import { useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { fetchMedicalRecord } from '../api/doctor/medicalRecord'
import { errorMessage, useI18n } from '../i18n/context'
import type { AppointmentSummary } from '../types/clinical'
import { Chip } from './DoctorUi'
import { fmtDay } from './doctorFormat'

interface Props {
  patientId: string
}

const PAGE_SIZE = 5

function appointmentStatusMeta(status: string, checkInTime?: string | null): { label: string; tone: 'green' | 'blue' | 'grey' } {
  switch (status) {
    case 'Completed':
      return { label: 'Đã khám', tone: 'green' }
    case 'Booked':
      return { label: checkInTime ? 'Chờ khám' : 'Đã đặt', tone: 'blue' }
    case 'CheckedIn':
      return { label: 'Đã check-in', tone: 'blue' }
    case 'Cancelled':
      return { label: 'Đã hủy', tone: 'grey' }
    default:
      return { label: status, tone: 'grey' }
  }
}

export default function AppointmentHistoryTab({ patientId }: Props) {
  const { t } = useI18n()
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([])
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchMedicalRecord(patientId)
      .then((data) => {
        if (!active) return
        setAppointments(data.appointments)
        setPage(1)
        setError('')
      })
      .catch((err) => {
        if (!active) return
        setAppointments([])
        setError(err instanceof ApiError && err.status === 404 ? '' : errorMessage(t, err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })
    return () => { active = false }
  }, [patientId, t])

  if (loading) {
    return <div className="dr-card dr-section">Đang tải lịch sử khám...</div>
  }

  const totalPages = Math.max(1, Math.ceil(appointments.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const visibleAppointments = appointments.slice(start, start + PAGE_SIZE)
  const from = appointments.length === 0 ? 0 : start + 1
  const to = Math.min(start + PAGE_SIZE, appointments.length)

  return (
    <div className="dr-card dr-section">
      <h3>Lịch sử khám</h3>
      {error && <div role="alert" className="dr-msg dr-msg--err">{error}</div>}
      <div className="dr-table-wrap">
        <table className="dr-table">
          <thead>
            <tr>
              <th>Thời gian</th>
              <th>Bác sĩ</th>
              <th>Trạng thái</th>
              <th>Kết luận</th>
            </tr>
          </thead>
          <tbody>
            {visibleAppointments.map((appointment) => {
              const status = appointmentStatusMeta(appointment.status, appointment.checkInTime)
              const summary = appointment.conclusion?.trim() || appointment.findings?.trim()
              return (
                <tr key={appointment.appointmentId}>
                  <td>{fmtDay(appointment.scheduledStart, true)}</td>
                  <td>{appointment.doctorName ?? <span className="dr-muted">Chưa rõ</span>}</td>
                  <td><Chip tone={status.tone}>{status.label}</Chip></td>
                  <td>{summary || <span className="dr-muted">Chưa có</span>}</td>
                </tr>
              )
            })}
            {appointments.length === 0 && !error && (
              <tr><td colSpan={4} className="dr-empty">Chưa có lịch sử khám.</td></tr>
            )}
          </tbody>
        </table>
      </div>
      {appointments.length > PAGE_SIZE && (
        <div className="dr-pagination" style={{ margin: '0 -18px -18px', borderRadius: '0 0 14px 14px' }}>
          <span>Hiển thị <strong>{from}–{to}</strong> / <strong>{appointments.length}</strong> lần khám</span>
          <div className="dr-pagination__pages">
            <button type="button" className="dr-pg" disabled={currentPage <= 1}
              onClick={() => setPage((previous) => Math.max(1, previous - 1))}>
              Trước
            </button>
            {Array.from({ length: totalPages }, (_, index) => index + 1).map((number) => (
              <button key={number} type="button"
                className={`dr-pg${number === currentPage ? ' dr-pg--on' : ''}`}
                onClick={() => setPage(number)}>
                {number}
              </button>
            ))}
            <button type="button" className="dr-pg" disabled={currentPage >= totalPages}
              onClick={() => setPage((previous) => Math.min(totalPages, previous + 1))}>
              Sau
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

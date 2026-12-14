import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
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

function formatIsoDate(isoDate: string | null): string | null {
  if (!isoDate) return null
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

function statusMeta(status: string, checkInTime?: string | null): { label: string; tone: 'green' | 'blue' | 'grey' } {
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

/** Doctor patient exam results tab: lists patient appointments and opens M3 AppointmentDetailPage. */
export default function ExamResultsTab({ patientId }: Props) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([])
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchMedicalRecord(patientId)
      .then((data) => {
        setAppointments(data.appointments)
        setPage(1)
        setError('')
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setAppointments([])
          setError('')
        } else {
          setError(errorMessage(t, err))
        }
      })
      .finally(() => setLoading(false))
  }, [patientId, t])

  if (loading) {
    return <div className="dr-card dr-section">Đang tải kết quả khám...</div>
  }

  const totalPages = Math.max(1, Math.ceil(appointments.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const visible = appointments.slice(start, start + PAGE_SIZE)
  const from = appointments.length === 0 ? 0 : start + 1
  const to = Math.min(start + PAGE_SIZE, appointments.length)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className="dr-card dr-section dr-msg dr-msg--err">{error}</div>}

      <div className="dr-card dr-section">
        <h3>Kết quả khám</h3>
        <div className="dr-table-wrap">
          <table className="dr-table">
            <thead>
              <tr>
                <th>Thời gian</th>
                <th>Bác sĩ</th>
                <th>Trạng thái</th>
                <th>Nhận định</th>
                <th>Kết luận</th>
                <th>Tái khám</th>
                <th className="dr-table__right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((a) => {
                const st = statusMeta(a.status, a.checkInTime)
                return (
                  <tr key={a.appointmentId}>
                    <td className="dr-nowrap">{fmtDay(a.scheduledStart, true)}</td>
                    <td className="dr-nowrap">{a.doctorName ?? <span className="dr-muted">Chưa rõ</span>}</td>
                    <td className="dr-nowrap"><Chip tone={st.tone}>{st.label}</Chip></td>
                    <td className="dr-note-cell" title={a.findings?.trim() || undefined}>
                      {a.findings?.trim() ? <span className="dr-clamp-2">{a.findings}</span> : <span className="dr-muted">Chưa có</span>}
                    </td>
                    <td className="dr-note-cell" title={a.conclusion?.trim() || undefined}>
                      {a.conclusion?.trim() ? <span className="dr-clamp-2">{a.conclusion}</span> : <span className="dr-muted">Chưa có</span>}
                    </td>
                    <td className="dr-nowrap">
                      {formatIsoDate(a.suggestedReexamDate) ?? <span className="dr-muted">Chưa có</span>}
                    </td>
                    <td className="dr-table__right dr-nowrap">
                      <button
                        type="button"
                        className="dr-btn dr-btn--soft dr-btn--sm"
                        onClick={() => navigate(`/doctor/appointments/${a.appointmentId}`)}
                      >
                        {a.status === 'Completed' ? 'Xem kết quả' : 'Mở buổi khám'}
                      </button>
                    </td>
                  </tr>
                )
              })}
              {appointments.length === 0 && (
                <tr><td colSpan={7} className="dr-empty">Chưa có buổi khám nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
        {appointments.length > PAGE_SIZE && (
          <div className="dr-pagination" style={{ margin: '0 -18px -18px', borderRadius: '0 0 14px 14px' }}>
            <span>
              Hiển thị <strong>{from}–{to}</strong> / <strong>{appointments.length}</strong> buổi khám
            </span>
            <div className="dr-pagination__pages">
              <button type="button" className="dr-pg" disabled={currentPage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}>
                Trước
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map((n) => (
                <button key={n} type="button"
                  className={`dr-pg${n === currentPage ? ' dr-pg--on' : ''}`}
                  onClick={() => setPage(n)}>
                  {n}
                </button>
              ))}
              <button type="button" className="dr-pg" disabled={currentPage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}>
                Sau
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

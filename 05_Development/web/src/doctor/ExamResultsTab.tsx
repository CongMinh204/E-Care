import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { fetchMedicalRecord } from '../api/doctor/medicalRecord'
import { errorMessage } from '../i18n/errors'
import type { AppointmentSummary } from '../types/clinical'
import { Chip } from './DoctorUi'
import { fmtDay } from './doctorFormat'

interface Props {
  patientId: string
}

const PAGE_SIZE = 5

/** Status filters; "Completed" first, because the tab is about results. */
const FILTERS = ['Completed', 'Booked', 'NoShow', 'Cancelled', 'ALL'] as const
type Filter = (typeof FILTERS)[number]

const FILTER_LABEL: Record<Filter, string> = {
  Completed: 'Đã khám',
  Booked: 'Sắp tới',
  NoShow: 'Không đến',
  Cancelled: 'Đã hủy',
  ALL: 'Tất cả',
}

const STATUS_TONE: Record<string, 'green' | 'blue' | 'grey' | 'amber'> = {
  Completed: 'green',
  Booked: 'blue',
  NoShow: 'amber',
  Cancelled: 'grey',
}

const STATUS_LABEL: Record<string, string> = {
  Completed: 'Đã khám',
  Booked: 'Đã đặt',
  NoShow: 'Không đến',
  Cancelled: 'Đã hủy',
}

function formatIsoDate(isoDate: string | null): string | null {
  if (!isoDate) return null
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

/** Page numbers to show: all when few, otherwise the first, the last and the ones around the current page. */
function pageList(current: number, total: number): (number | '…')[] {
  if (total <= 7) return Array.from({ length: total }, (_, i) => i + 1)
  const pages: (number | '…')[] = [1]
  const from = Math.max(2, current - 1)
  const to = Math.min(total - 1, current + 1)
  if (from > 2) pages.push('…')
  for (let n = from; n <= to; n++) pages.push(n)
  if (to < total - 1) pages.push('…')
  pages.push(total)
  return pages
}

/** Doctor patient exam results tab: the patient's visits by status; a visit opens AppointmentDetailPage. */
export default function ExamResultsTab({ patientId }: Props) {
  const navigate = useNavigate()
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([])
  const [filter, setFilter] = useState<Filter>('Completed')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchMedicalRecord(patientId)
      .then((data) => {
        setAppointments(data.appointments)
        setError('')
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setAppointments([])
          setError('')
        } else {
          setError(errorMessage(err))
        }
      })
      .finally(() => setLoading(false))
  }, [patientId])

  if (loading) {
    return <div className="dr-card dr-section">Đang tải kết quả khám…</div>
  }

  const countOf = (f: Filter) => (f === 'ALL' ? appointments.length : appointments.filter((a) => a.status === f).length)
  const shown = filter === 'ALL' ? appointments : appointments.filter((a) => a.status === filter)
  const totalPages = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const visible = shown.slice(start, start + PAGE_SIZE)
  const from = shown.length === 0 ? 0 : start + 1
  const to = Math.min(start + PAGE_SIZE, shown.length)

  const choose = (f: Filter) => {
    setFilter(f)
    setPage(1)
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className="dr-card dr-section dr-msg dr-msg--err">{error}</div>}

      <div className="dr-card dr-section">
        <h3>Kết quả khám</h3>
        <div className="dr-filters" role="tablist" style={{ marginBottom: 14 }}>
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className={filter === f ? 'dr-pill dr-pill--on' : 'dr-pill'}
              onClick={() => choose(f)}
            >
              {FILTER_LABEL[f]} ({countOf(f)})
            </button>
          ))}
        </div>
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
                return (
                  <tr key={a.appointmentId}>
                    <td className="dr-nowrap">{fmtDay(a.scheduledStart, true)}</td>
                    <td className="dr-nowrap">{a.doctorName ?? <span className="dr-muted">Chưa rõ</span>}</td>
                    <td className="dr-nowrap">
                      <Chip tone={STATUS_TONE[a.status] ?? 'grey'}>
                        {a.status === 'Booked' && a.checkInTime ? 'Chờ khám'
                          : STATUS_LABEL[a.status] ?? a.status}
                      </Chip>
                    </td>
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
                        // "from=patient": the visit page then offers a way back to this tab.
                        onClick={() => navigate(`/doctor/appointments/${a.appointmentId}?from=patient`)}
                      >
                        {a.status === 'Completed' ? 'Xem kết quả' : 'Mở buổi khám'}
                      </button>
                    </td>
                  </tr>
                )
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={7} className="dr-empty">
                    {appointments.length === 0 ? 'Chưa có buổi khám nào.' : 'Không có buổi khám nào ở trạng thái này.'}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {shown.length > 0 && (
          <div className="dr-pagination" style={{ margin: '0 -18px -18px', borderRadius: '0 0 14px 14px' }}>
            <span>
              {`Hiển thị ${String(from)}–${String(to)} / ${String(shown.length)} buổi khám`}
            </span>
            {totalPages > 1 && (
              <div className="dr-pagination__pages">
                <button type="button" className="dr-pg" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                  Trước
                </button>
                {pageList(currentPage, totalPages).map((n, i) =>
                  n === '…' ? (
                    <span key={`gap-${i}`} className="dr-muted">…</span>
                  ) : (
                    <button
                      key={n}
                      type="button"
                      className={`dr-pg${n === currentPage ? ' dr-pg--on' : ''}`}
                      aria-current={n === currentPage ? 'page' : undefined}
                      onClick={() => setPage(n)}
                    >
                      {n}
                    </button>
                  ),
                )}
                <button
                  type="button"
                  className="dr-pg"
                  disabled={currentPage >= totalPages}
                  onClick={() => setPage(currentPage + 1)}
                >
                  Sau
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

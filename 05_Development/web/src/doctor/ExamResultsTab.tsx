import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { ApiError } from '../api/client'
import { fetchMedicalRecord } from '../api/doctor/medicalRecord'
import { errorMessage, useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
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

const FILTER_LABEL: Record<Filter, MessageKey> = {
  Completed: 'results.filter.Completed',
  Booked: 'results.filter.Booked',
  NoShow: 'results.filter.NoShow',
  Cancelled: 'results.filter.Cancelled',
  ALL: 'results.filter.ALL',
}

const STATUS_TONE: Record<string, 'green' | 'blue' | 'grey' | 'amber'> = {
  Completed: 'green',
  Booked: 'blue',
  NoShow: 'amber',
  Cancelled: 'grey',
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
  const { t } = useI18n()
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
          setError(errorMessage(t, err))
        }
      })
      .finally(() => setLoading(false))
  }, [patientId, t])

  if (loading) {
    return <div className="dr-card dr-section">{t('results.loading')}</div>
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
        <h3>{t('results.title')}</h3>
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
              {t(FILTER_LABEL[f])} ({countOf(f)})
            </button>
          ))}
        </div>
        <div className="dr-table-wrap">
          <table className="dr-table">
            <thead>
              <tr>
                <th>{t('results.col.time')}</th>
                <th>{t('results.col.doctor')}</th>
                <th>{t('results.col.status')}</th>
                <th>{t('results.col.findings')}</th>
                <th>{t('results.col.conclusion')}</th>
                <th>{t('results.col.reexam')}</th>
                <th className="dr-table__right">{t('results.col.action')}</th>
              </tr>
            </thead>
            <tbody>
              {visible.map((a) => {
                const statusKey = `results.status.${a.status}` as MessageKey
                return (
                  <tr key={a.appointmentId}>
                    <td className="dr-nowrap">{fmtDay(a.scheduledStart, true)}</td>
                    <td className="dr-nowrap">{a.doctorName ?? <span className="dr-muted">{t('results.unknown')}</span>}</td>
                    <td className="dr-nowrap">
                      <Chip tone={STATUS_TONE[a.status] ?? 'grey'}>
                        {a.status === 'Booked' && a.checkInTime ? t('results.status.Waiting')
                          : STATUS_TONE[a.status] ? t(statusKey) : a.status}
                      </Chip>
                    </td>
                    <td className="dr-note-cell" title={a.findings?.trim() || undefined}>
                      {a.findings?.trim() ? <span className="dr-clamp-2">{a.findings}</span> : <span className="dr-muted">{t('results.none')}</span>}
                    </td>
                    <td className="dr-note-cell" title={a.conclusion?.trim() || undefined}>
                      {a.conclusion?.trim() ? <span className="dr-clamp-2">{a.conclusion}</span> : <span className="dr-muted">{t('results.none')}</span>}
                    </td>
                    <td className="dr-nowrap">
                      {formatIsoDate(a.suggestedReexamDate) ?? <span className="dr-muted">{t('results.none')}</span>}
                    </td>
                    <td className="dr-table__right dr-nowrap">
                      <button
                        type="button"
                        className="dr-btn dr-btn--soft dr-btn--sm"
                        // "from=patient": the visit page then offers a way back to this tab.
                        onClick={() => navigate(`/doctor/appointments/${a.appointmentId}?from=patient`)}
                      >
                        {t(a.status === 'Completed' ? 'results.viewResult' : 'results.openVisit')}
                      </button>
                    </td>
                  </tr>
                )
              })}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={7} className="dr-empty">
                    {t(appointments.length === 0 ? 'results.empty' : 'results.emptyFilter')}
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        {shown.length > 0 && (
          <div className="dr-pagination" style={{ margin: '0 -18px -18px', borderRadius: '0 0 14px 14px' }}>
            <span>
              {t('results.showing')
                .replace('{from}', String(from))
                .replace('{to}', String(to))
                .replace('{total}', String(shown.length))}
            </span>
            {totalPages > 1 && (
              <div className="dr-pagination__pages">
                <button type="button" className="dr-pg" disabled={currentPage <= 1} onClick={() => setPage(currentPage - 1)}>
                  {t('results.prev')}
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
                  {t('results.next')}
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

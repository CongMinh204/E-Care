import { useEffect, useState } from 'react'
import { useNavigate, useSearchParams } from 'react-router-dom'
import { fetchDoctorPatients } from '../api/doctor/patients'
import type { DoctorPatientSummary } from '../api/doctor/patients'
import { Icon } from '../components/Icon'
import { errorMessage, useI18n } from '../i18n/context'
import { PatientAlertsDialog } from './PatientAlertsDialog'
import { PatientConditions } from './PatientConditions'
import { formatClinicDate, formatNextAppointment, isClinicToday, patientGender, selectPatients } from './patientList'
import type { PatientListFilters } from './patientList'
import { PatientCallDialog } from './PatientCallOptions'
import '../css/doctor.css'

const PAGE_SIZE = 5
const POLL_MS = 10_000

/** Assigned patients and their saved clinical summaries, independent of the live watch. */
export function PatientListPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [params, setParams] = useSearchParams()
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [callResults, setCallResults] = useState<Record<number, boolean>>({})
  const [callPatient, setCallPatient] = useState<DoctorPatientSummary | null>(null)
  const [selectedPatient, setSelectedPatient] = useState<DoctorPatientSummary | null>(null)

  const exam = params.get('exam')
  const alert = params.get('alert')
  const filters: PatientListFilters = {
    query: params.get('q') ?? '',
    exam: exam === 'new' || exam === 'done' ? exam : 'all',
    alert: alert === 'critical' || alert === 'warning' || alert === 'any' || alert === 'none' ? alert : 'all',
    today: params.get('today') === '1',
    male: params.get('male') === '1',
    female: params.get('female') === '1',
  }
  const requestedPage = Number(params.get('page') ?? '1')
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1

  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (document.hidden || pending) return
      pending = true
      try {
        const data = await fetchDoctorPatients()
        if (!active) return
        setPatients(data)
        setCallPatient(current => {
          if (!current) return null
          return data.find(p => p.patientId === current.patientId && p.phone === current.phone) ?? null
        })
        setError('')
      } catch (err) {
        if (!active) return
        setPatients([])
        setCallPatient(null)
        setError(errorMessage(t, err))
      } finally {
        pending = false
        if (active) setLoading(false)
      }
    }
    void refresh()
    const timer = window.setInterval(() => { void refresh() }, POLL_MS)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [retry, t])

  function changeFilters(next: Partial<PatientListFilters>) {
    const updated = { ...filters, ...next }
    const query = new URLSearchParams()
    if (updated.query) query.set('q', updated.query)
    if (updated.exam !== 'all') query.set('exam', updated.exam)
    if (updated.alert !== 'all') query.set('alert', updated.alert)
    if (updated.today) query.set('today', '1')
    if (updated.male) query.set('male', '1')
    if (updated.female) query.set('female', '1')
    setParams(query, { replace: true })
  }

  function changePage(next: number) {
    const query = new URLSearchParams(params)
    if (next === 1) query.delete('page')
    else query.set('page', String(next))
    setParams(query, { replace: true })
  }

  const filtered = selectPatients(patients, filters)
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const visiblePatients = filtered.slice(start, start + PAGE_SIZE)
  const from = filtered.length === 0 ? 0 : start + 1
  const to = Math.min(start + PAGE_SIZE, filtered.length)

  return (
    <div className="dr-page">
      <div className="dr-card dr-table-card dr-patient-list">
        <div className="dr-pl-search-row">
          <label className="dr-pl-search">
            <Icon name="search" size={16} />
            <input type="search" aria-label="Tìm bệnh nhân"
              placeholder="Tìm tên, mã bệnh nhân hoặc số điện thoại..."
              value={filters.query} onChange={event => changeFilters({ query: event.target.value })} />
          </label>
          <span className="dr-pl-count"><strong>{filtered.length}</strong>
            {filtered.length < patients.length ? ` phù hợp / ${patients.length} bệnh nhân` : ' bệnh nhân'}
          </span>
        </div>
        <div className="dr-pl-filters">
          <select aria-label="Tình trạng khám" className="dr-input" value={filters.exam}
            onChange={event => changeFilters({ exam: event.target.value as PatientListFilters['exam'] })}>
            <option value="all">Tất cả tình trạng khám</option>
            <option value="new">Chưa khám lần đầu</option>
            <option value="done">Đã khám</option>
          </select>
          <select aria-label="Cảnh báo chưa giải quyết" className="dr-input" value={filters.alert}
            onChange={event => changeFilters({ alert: event.target.value as PatientListFilters['alert'] })}>
            <option value="all">Tất cả mức cảnh báo</option>
            <option value="critical">Có cảnh báo nghiêm trọng</option>
            <option value="warning">Có cảnh báo cần chú ý</option>
            <option value="any">Có cảnh báo chưa giải quyết</option>
            <option value="none">Không có cảnh báo</option>
          </select>
          <label className="dr-pl-today">
            <input type="checkbox" checked={filters.today}
              onChange={event => changeFilters({ today: event.target.checked })} />
            Có lịch hôm nay
          </label>
          <label className="dr-pl-today">
            <input type="checkbox" checked={Boolean(filters.male)}
              onChange={event => changeFilters({ male: event.target.checked })} />
            Nam
          </label>
          <label className="dr-pl-today">
            <input type="checkbox" checked={Boolean(filters.female)}
              onChange={event => changeFilters({ female: event.target.checked })} />
            Nữ
          </label>
          <button type="button" className="dr-pl-reset"
            onClick={() => setParams({}, { replace: true })}>Xóa bộ lọc</button>
        </div>

        <div className="dr-table-wrap">
          <table className="dr-table dr-pl-table">
            <colgroup>
              <col className="dr-pl-col-patient" /><col className="dr-pl-col-phone" />
              <col className="dr-pl-col-condition" /><col className="dr-pl-col-visit" />
              <col className="dr-pl-col-next" /><col className="dr-pl-col-alert" />
              <col className="dr-pl-col-action" />
            </colgroup>
            <thead>
              <tr>
                <th>Bệnh nhân</th><th>Số điện thoại</th><th>Bệnh mạn tính</th>
                <th>Khám bệnh</th><th>Lịch hẹn</th><th>Cảnh báo</th><th className="dr-table__right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={7} className="dr-empty">Đang tải danh sách bệnh nhân...</td></tr>
              ) : error ? (
                <tr><td colSpan={7} className="dr-empty">
                  <div role="alert" className="dr-danger">Không tải được danh sách bệnh nhân. {error}</div>
                  <button type="button" className="dr-btn dr-btn--soft dr-pl-retry"
                    onClick={() => { setLoading(true); setRetry(value => value + 1) }}>Thử lại</button>
                </td></tr>
              ) : visiblePatients.map(patient => (
                <tr key={patient.patientId} className={patient.hasCriticalAlert ? 'dr-pl-row-critical' : undefined}>
                  <td>
                    <strong className="dr-pl-name">{patient.fullName || patient.patientCode}</strong>
                    <span className="dr-pl-code">{patient.patientCode}</span>
                    <span className="dr-pl-demographic">{patientGender(patient.gender)} · {patient.age ?? '—'} tuổi</span>
                  </td>
                  <td>
                    <span className="dr-pl-phone">{patient.phone || 'Chưa ghi nhận'}</span>
                    <button className="dr-call-trigger" type="button" onClick={() => setCallPatient(patient)}>
                      <Icon name="phone" size={14} /> Gọi điện
                    </button>
                  </td>
                  <td><PatientConditions conditions={patient.activeConditions} patientId={patient.patientId} /></td>
                  <td>
                    {patient.lastCompletedAt ? (
                      <span className="dr-pl-visit">Đã khám<small>Gần nhất: {formatClinicDate(patient.lastCompletedAt)}</small></span>
                    ) : <span className="dr-pl-new">Chưa khám</span>}
                  </td>
                  <td>
                    {patient.nextBookedAt ? (
                      <span className={isClinicToday(patient.nextBookedAt, patient.hasBookedToday)
                        ? 'dr-pl-next dr-pl-next--today' : 'dr-pl-next'}>
                        <Icon name="calendar" size={13} />
                        {formatNextAppointment(patient.nextBookedAt, patient.hasBookedToday)}
                      </span>
                    ) : <span className="dr-pl-muted">Không có</span>}
                  </td>
                  <td>
                    {patient.hasCriticalAlert || patient.hasWarningAlert ? (
                      <div className="dr-pl-alert-stack">
                        {patient.hasCriticalAlert && <button type="button" className="dr-pl-alert dr-pl-alert--critical"
                          onClick={() => setSelectedPatient(patient)}>Nghiêm trọng</button>}
                        {patient.hasWarningAlert && <button type="button" className="dr-pl-alert dr-pl-alert--warning"
                          onClick={() => setSelectedPatient(patient)}>Cần chú ý</button>}
                      </div>
                    ) : <span className="dr-pl-muted">Không có</span>}
                  </td>
                  <td className="dr-table__right">
                    <button type="button" className="dr-btn dr-pl-profile"
                      onClick={() => navigate(`/doctor/patients/${patient.patientId}`)}>Xem hồ sơ</button>
                  </td>
                </tr>
              ))}
              {!loading && !error && filtered.length === 0 && (
                <tr><td colSpan={7} className="dr-empty">
                  {patients.length === 0 ? 'Chưa có bệnh nhân được phân công.' : 'Không có bệnh nhân phù hợp.'}
                </td></tr>
              )}
            </tbody>
          </table>
        </div>
        {!loading && !error && (
          <div className="dr-pagination">
            <span>Hiển thị <strong>{from}–{to} / {filtered.length}</strong> bệnh nhân</span>
            <div className="dr-pagination__pages">
              <button type="button" className="dr-pg" disabled={currentPage <= 1}
                onClick={() => changePage(currentPage - 1)}>Trước</button>
              {Array.from({ length: totalPages }, (_, index) => index + 1).map(number => (
                <button key={number} type="button" className={`dr-pg${number === currentPage ? ' dr-pg--on' : ''}`}
                  aria-current={number === currentPage ? 'page' : undefined}
                  onClick={() => changePage(number)}>{number}</button>
              ))}
              <button type="button" className="dr-pg" disabled={currentPage >= totalPages}
                onClick={() => changePage(currentPage + 1)}>Sau</button>
            </div>
          </div>
        )}
      </div>
      {callPatient && (
        <PatientCallDialog
          key={callPatient.patientId}
          patient={callPatient}
          close={() => setCallPatient(null)}
          contacted={callResults[callPatient.patientId]}
          onResult={contacted => {
            setCallResults(previous => ({ ...previous, [callPatient.patientId]: contacted }))
            setCallPatient(null)
          }}
        />
      )}
      {selectedPatient && <PatientAlertsDialog key={selectedPatient.patientId} patient={selectedPatient}
        onClose={() => { setSelectedPatient(null); setRetry(value => value + 1) }} />}
    </div>
  )
}

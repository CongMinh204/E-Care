import { useEffect, useState, useRef, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { fetchDoctorPatients, updatePatientReview, type ReviewAction } from '../api/doctor/patients'
import type { DoctorPatientSummary } from '../api/doctor/patients'
import { Icon } from '../components/Icon'
import { errorMessage, useI18n } from '../i18n/context'
import { PatientAlertsDialog } from './PatientAlertsDialog'
import { PatientAgenda } from './PatientAgenda'
import { clinicDateTime } from './patientOverview'
import { formatClinicDate, groupPatients, selectPatients, groupReviews } from './patientList'
import { PatientCallDialog } from './PatientCallOptions'
import '../css/doctor.css'

const PAGE_SIZE = 5
const POLL_MS = 10_000

function ClinicTime({ now }: { now: Date }) {
  const timeZone = 'Asia/Ho_Chi_Minh'
  const time = now.toLocaleTimeString('vi-VN', { timeZone, hour: '2-digit', minute: '2-digit' })
  const day = now.toLocaleDateString('vi-VN', { timeZone, weekday: 'long' })
  const date = now.toLocaleDateString('vi-VN', { timeZone, day: '2-digit', month: '2-digit', year: 'numeric' })
  return <time dateTime={now.toISOString()}>{time} · {day}, {date}</time>
}

/** Assigned patients and their saved clinical summaries, independent of the live watch. */
export function PatientListPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const { patientTools: tools } = useOutletContext<{
    patientTools: HTMLDivElement | null
  }>()
  const [clock, setClock] = useState(() => new Date())
  const now = clinicDateTime(clock)
  const today = now.slice(0, 10)
  const [params, setParams] = useSearchParams()
  const { state, key } = useLocation()
  const locationKey = useRef(key)
  const revision = useRef(0)
  useLayoutEffect(() => {
    locationKey.current = key
    return () => { locationKey.current = '' }
  }, [key])
  const group = params.get('group')
  const task = group === 'alerts' || group === 'watching' || group === 'arrived' || group === 'examined' || group === 'todo' || group === 'done'
    ? group : 'all'
  const labels = {
    all: 'Tất cả bệnh nhân', alerts: 'Cảnh báo mới', watching: 'Cảnh báo đã tiếp nhận',
    arrived: 'Chờ khám', examined: 'Đã khám', todo: 'Cần rà soát', done: 'Đã rà soát',
  }
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [callPatient, setCallPatient] = useState<DoctorPatientSummary | null>(null)
  const [selectedPatient, setSelectedPatient] = useState<DoctorPatientSummary | null>(null)

  const search = state?.query ?? params.get('q') ?? ''
  const requestedPage = Number(params.get('page') ?? '1')
  const page = Number.isSafeInteger(requestedPage) && requestedPage > 0 ? requestedPage : 1

  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (document.hidden || pending) return
      setClock(new Date())
      pending = true
      const startedAt = revision.current
      try {
        const data = await fetchDoctorPatients()
        if (!active || startedAt !== revision.current) return
        setPatients(data)
        setSelectedPatient(current => data.find(p => p.patientId === current?.patientId) ?? null)
        setCallPatient(current => {
          if (!current) return null
          return data.find(p => p.patientId === current.patientId && p.phone === current.phone) ?? null
        })
        setError('')
      } catch (err) {
        if (!active || startedAt !== revision.current) return
        setPatients([])
        setSelectedPatient(null)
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

  function changePage(next: number) {
    const query = new URLSearchParams(params)
    if (next === 1) query.delete('page')
    else query.set('page', String(next))
    setParams(query, { replace: true, state: { query: search } })
  }

  const rows = selectPatients(patients, { query: search, exam: 'all', alert: 'all', today: false })
  const groups = {
    ...groupPatients(rows),
    ...groupReviews(rows, today),
  }
  const filtered = groups[task]
  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE))
  // Keep the same patient in view even when a poll changes the priority order.
  const selectedIndex = filtered.findIndex(p => p.patientId === state?.selectedId)
  const currentPage = selectedIndex >= 0 ? Math.floor(selectedIndex / PAGE_SIZE) + 1 : Math.min(page, totalPages)
  const start = (currentPage - 1) * PAGE_SIZE
  const visiblePatients = filtered.slice(start, start + PAGE_SIZE)
  const from = filtered.length === 0 ? 0 : start + 1
  const to = Math.min(start + PAGE_SIZE, filtered.length)

  const selected = state?.selectedId == null ? visiblePatients[0] : filtered[selectedIndex]
  const selectedId = selected?.patientId
  useEffect(() => {
    if (!selectedId || (state?.selectedId === selectedId && page === currentPage)) return
    const next = new URLSearchParams(params)
    if (currentPage === 1) next.delete('page')
    else next.set('page', String(currentPage))
    setParams(next, { replace: true, state: { query: search, selectedId } })
  }, [currentPage, search, page, params, selectedId, setParams, state?.selectedId])

  async function updateReview(patient: DoctorPatientSummary, action: ReviewAction, note?: string) {
    const review = await updatePatientReview(patient, action, note).catch(error => {
      if (error.status === 409 || error.status === 403) setRetry(value => value + 1)
      throw error
    })
    // A poll started before the write may still contain the old note or status.
    revision.current++
    setPatients(previous => previous.map(row =>
      row.patientId === patient.patientId ? { ...row, review } : row))

    if (locationKey.current !== key || action === 'save') return
    if (task === 'todo' || task === 'done') {
      const remaining = filtered.filter(p => p.patientId !== patient.patientId)
      const next = remaining[selectedIndex] ?? remaining[0]
      setParams(params, { replace: true, state: { query: search, selectedId: next?.patientId } })
    }
  }

  function showAll() {
    setParams({}, { replace: true })
  }

  function taskButton(key: Exclude<keyof typeof labels, 'all'>, tone: string) {
    return (
      <button type="button" aria-pressed={task === key} onClick={() => {
        const next = new URLSearchParams(params)
        next.delete('page')
        next.set('group', key)
        setParams(next, { replace: true, state: { query: search } })
      }}>
        {labels[key]} <span className={tone}>{groups[key].length}</span>
      </button>
    )
  }

  return (
    <div className="dr-page dr-patient-list patient-agenda">
      {tools && createPortal(
        <>
          <ClinicTime now={clock} />
          <label className="layout-search">
            <Icon name="search" size={17} />
            <input type="search" aria-label="Tìm bệnh nhân" placeholder="Tìm tên, mã BN, số điện thoại"
              value={search} onChange={event => setParams({}, { replace: true, state: { query: event.target.value } })} />
          </label>
          <button type="button" aria-pressed={task === 'all' && !search} onClick={showAll}>
            <Icon name="users" size={17} /> Tất cả ({loading || error ? '—' : patients.length})
          </button>
        </>, tools,
      )}
      <div className="ag-tasks">
        <section>
          <h3><span className="red"><Icon name="alert" size={17} /></span>Cần xử lý</h3>
          {taskButton('alerts', 'red')}
          {taskButton('watching', 'orange')}
        </section>
        <section>
          <h3><span className="blue"><Icon name="calendar" size={17} /></span>Theo dõi khám</h3>
          {taskButton('arrived', 'blue')}
          {taskButton('examined', 'green')}
        </section>
        <section>
          <h3><span className="green"><Icon name="file" size={17} /></span>Rà soát hôm nay</h3>
          {taskButton('todo', 'blue')}
          {taskButton('done', 'green')}
        </section>
      </div>
      {loading ? <p className="ag-empty">Đang tải danh sách…</p> : error ? (
        <div role="alert" className="ag-empty">
          Không tải được danh sách. {error}{' '}
          <button className="link" onClick={() => setRetry(value => value + 1)}>Thử lại</button>
        </div>
      ) : (
        <div className="ag-desk">
          <section className="ag-card ag-list">
            <div className="ag-head">
              <div className="ag-flex">
                <h3>{labels[task]} <span className="blue">{filtered.length}</span></h3>
                {task !== 'all' && <button className="link" onClick={showAll}>Xem tất cả</button>}
              </div>
            </div>
            <div className="ag-rows" key={task + ':' + currentPage}>
              {visiblePatients.map(p => (
                <button key={p.patientId} type="button" aria-pressed={p === selected}
                  onClick={() => setParams(params, { replace: true, state: { query: search, selectedId: p.patientId } })}>
                  <span>
                    <strong>{p.fullName || p.patientCode}</strong>
                    <small>{p.patientCode}{p.age != null && ` · ${p.age} tuổi`}
                      {p.waitingScheduledAt ? ' · Chờ khám ' + p.waitingScheduledAt.slice(11, 16)
                        : p.lastCompletedAt && ' · Khám ' + formatClinicDate(p.lastCompletedAt)}
                    </small>
                  </span>
                  {p.hasCriticalAlert ? <span className="red">Nghiêm trọng</span>
                    : p.hasWarningAlert && <span className="orange">Cần chú ý</span>}
                </button>
              ))}
              {!filtered.length && <p className="ag-empty">
                {patients.length === 0 ? 'Chưa có bệnh nhân được phân công.' : 'Không có bệnh nhân phù hợp.'}
              </p>}
            </div>
            <div className="dr-pagination">
              <span>{from}–{to} / {filtered.length}</span>
              <div className="dr-pagination__pages">
                <button disabled={currentPage <= 1} onClick={() => changePage(currentPage - 1)}>Trước</button>
                <strong>{currentPage} / {totalPages}</strong>
                <button disabled={currentPage >= totalPages} onClick={() => changePage(currentPage + 1)}>Sau</button>
              </div>
            </div>
          </section>
          {!selected && filtered.length > 0 && (
            <p className="ag-empty">Bệnh nhân đã rời danh sách này. Hãy chọn bệnh nhân khác.</p>
          )}
          {selected && (
            <PatientAgenda key={selected.patientId + today} patient={selected}
              now={now} onReview={updateReview}
              onCall={() => setCallPatient(selected)} onAlerts={() => setSelectedPatient(selected)}
              onProfile={() => navigate(`/doctor/patients/${selected.patientId}`, {
                state: { tab: 'record', from: params.toString(), listState: state },
              })} />
          )}
        </div>
      )}
      {callPatient && (
        <PatientCallDialog
          key={callPatient.patientId}
          patient={callPatient}
          close={() => setCallPatient(null)}
        />
      )}
      {selectedPatient && <PatientAlertsDialog key={selectedPatient.patientId} patient={selectedPatient}
        onClose={() => { setSelectedPatient(null); setRetry(value => value + 1) }} />}
    </div>
  )
}

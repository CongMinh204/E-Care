import { useEffect, useState, useRef, useLayoutEffect } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate, useOutletContext, useSearchParams } from 'react-router-dom'
import { fetchDoctorPatients, updatePatientReview, type ReviewAction } from '../api/doctor/patients'
import type { DoctorPatientSummary } from '../api/doctor/patients'
import { Icon } from '../components/Icon'
import { errorMessage } from '../i18n/errors'
import { PatientAgenda } from './PatientAgenda'
import { clinicDateTime } from './patientOverview'
import { formatClinicDate, groupPatients, selectPatients, groupReviews } from './patientList'
import { PatientCallDialog } from './PatientCallOptions'
import '../css/doctor.css'

const POLL_MS = 10_000

/** Assigned patients and their saved clinical summaries, independent of the live watch. */
export function PatientListPage() {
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
  const task = group === 'arrived' || group === 'examined' || group === 'todo' || group === 'done'
    ? group : 'all'
  const labels = {
    all: 'Tất cả bệnh nhân',
    arrived: 'Chờ khám', examined: 'Đã khám', todo: 'Cần rà soát', done: 'Đã rà soát',
  }
  const [patients, setPatients] = useState<DoctorPatientSummary[]>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [retry, setRetry] = useState(0)
  const [callPatient, setCallPatient] = useState<DoctorPatientSummary | null>(null)
  const selectedRowRef = useRef<HTMLButtonElement>(null)

  const search = state?.query ?? params.get('q') ?? ''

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
        setCallPatient(current => {
          if (!current) return null
          return data.find(p => p.patientId === current.patientId && p.phone === current.phone) ?? null
        })
        setError('')
      } catch (err) {
        if (!active || startedAt !== revision.current) return
        setPatients([])
        setCallPatient(null)
        setError(errorMessage(err))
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
  }, [retry])

  const rows = selectPatients(patients, { query: search, exam: 'all', today: false })
  const groups = {
    ...groupPatients(rows),
    ...groupReviews(rows, today),
  }
  const filtered = groups[task]
  // Keep the same patient selected even when a poll changes the priority order.
  const selectedIndex = filtered.findIndex(p => p.patientId === state?.selectedId)

  const selected = state?.selectedId == null ? filtered[0] : filtered[selectedIndex]
  const selectedId = selected?.patientId
  useEffect(() => {
    if (!selectedId || (state?.selectedId === selectedId && !params.has('page'))) return
    const next = new URLSearchParams(params)
    next.delete('page')
    setParams(next, { replace: true, state: { query: search, selectedId } })
  }, [search, params, selectedId, setParams, state?.selectedId])

  useLayoutEffect(() => {
    selectedRowRef.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' })
  }, [selectedId, selectedIndex, task, search])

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
            <div className="ag-rows" key={task + ':' + search} role="region" aria-label="Danh sách bệnh nhân" tabIndex={0}>
              {filtered.map(p => (
                <button key={p.patientId} type="button" aria-pressed={p === selected} ref={p === selected ? selectedRowRef : null}
                  onClick={() => setParams(params, { replace: true, state: { query: search, selectedId: p.patientId } })}>
                  <span>
                    <strong>{p.fullName || 'Chưa có tên'}</strong>
                    <small>{[
                      p.age != null ? `${p.age} tuổi` : null,
                      p.waitingScheduledAt ? 'Chờ khám ' + p.waitingScheduledAt.slice(11, 16)
                        : p.lastCompletedAt ? 'Khám ' + formatClinicDate(p.lastCompletedAt) : null,
                    ].filter(Boolean).join(' · ')}</small>
                  </span>

                </button>
              ))}
              {!filtered.length && <p className="ag-empty">
                {patients.length === 0 ? 'Chưa có bệnh nhân được phân công.' : 'Không có bệnh nhân phù hợp.'}
              </p>}
            </div>
          </section>
          {!selected && filtered.length > 0 && (
            <p className="ag-empty">Bệnh nhân đã rời danh sách này. Hãy chọn bệnh nhân khác.</p>
          )}
          {selected && (
            <PatientAgenda key={selected.patientId + today} patient={selected}
              now={now} onReview={updateReview}
              onCall={() => setCallPatient(selected)}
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

    </div>
  )
}

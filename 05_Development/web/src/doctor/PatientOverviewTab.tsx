import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchMyAppointments } from '../api/doctor/appointments'
import { fetchLatestVitals } from '../api/doctor/medicalRecord'
import { fetchMedicationAdherence } from '../api/doctor/prescription'
import { Icon } from '../components/Icon'
import { errorMessage, useI18n } from '../i18n/context'
import type { AppointmentRow } from '../types/appointment'
import type { LatestVitals, MedicationAdherence } from '../types/clinical'
import type { PatientTabKey } from './doctorFormat'
import { formatClinicDate } from './patientList'
import { clinicDateTime, selectNextPatientAppointment } from './patientOverview'
import { getAdherenceRange } from './prescriptionView'

interface Props {
  patientId: string
  onTabChange: (tab: PatientTabKey) => void
}

const POLL_MS = 10_000
/** Saved medical-record readings, medication adherence and the next booked visit. */
export default function PatientOverviewTab({ patientId, onTabChange }: Props) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [vital, setVital] = useState<LatestVitals | null>(null)
  const [vitalsLoading, setVitalsLoading] = useState(true)
  const [vitalsError, setVitalsError] = useState('')
  const [adherence, setAdherence] = useState<MedicationAdherence | null>(null)
  const [adherenceLoading, setAdherenceLoading] = useState(true)
  const [adherenceError, setAdherenceError] = useState('')
  const [appointment, setAppointment] = useState<AppointmentRow | null>(null)
  const [today, setToday] = useState(() => clinicDateTime(new Date()).slice(0, 10))
  const [appointmentLoading, setAppointmentLoading] = useState(true)
  const [appointmentError, setAppointmentError] = useState('')
  const [retry, setRetry] = useState({ vitals: 0, adherence: 0, appointment: 0 })

  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (!active || document.hidden || pending) return
      pending = true
      try {
        const reading = await fetchLatestVitals(patientId)
        if (!active) return
        setVital(reading)
        setVitalsError('')
      } catch (err) {
        if (!active) return
        setVital(null)
        setVitalsError(errorMessage(t, err))
      } finally {
        pending = false
        if (active) setVitalsLoading(false)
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
  }, [patientId, retry.vitals, t])

  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (!active || document.hidden || pending) return
      pending = true
      const range = getAdherenceRange('30d', new Date())
      try {
        const data = await fetchMedicationAdherence(patientId, range.from, range.to)
        if (!active) return
        setAdherence(data)
        setAdherenceError('')
      } catch (err) {
        if (!active) return
        setAdherence(null)
        setAdherenceError(errorMessage(t, err))
      } finally {
        pending = false
        if (active) setAdherenceLoading(false)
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
  }, [patientId, retry.adherence, t])

  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (!active || document.hidden || pending) return
      pending = true
      try {
        const data = await fetchMyAppointments('ALL', { q: '', page: 0, size: 100 })
        if (!active) return
        const items = [...data.items]
        for (let page = 1; page < data.totalPages; page++) {
          const nextPage = await fetchMyAppointments('ALL', { q: '', page, size: 100 })
          if (!active) return
          items.push(...nextPage.items)
        }
        setAppointment(selectNextPatientAppointment(items, patientId, new Date()))
        setToday(clinicDateTime(new Date()).slice(0, 10))
        setAppointmentError('')
      } catch (err) {
        if (!active) return
        setAppointment(null)
        setAppointmentError(errorMessage(t, err))
      } finally {
        pending = false
        if (active) setAppointmentLoading(false)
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
  }, [patientId, retry.appointment, t])

  const completedDoses = adherence ? adherence.takenDoses + adherence.missedDoses : 0
  const rate = adherence?.adherenceRate ?? 0

  return (
    <div className="dr-overview">
      <section className="dr-card dr-overview-card" aria-labelledby="overview-vitals">
        <div className="dr-section__head">
          <h3 id="overview-vitals">Chỉ số gần nhất</h3>
          <button type="button" className="dr-link-btn" onClick={() => onTabChange('vitals')}>Xem chỉ số →</button>
        </div>
        {vitalsLoading ? <p className="dr-overview-muted" role="status">Đang tải chỉ số...</p> : vitalsError ? (
          <div className="dr-overview-error" role="alert">
            <p>Không tải được chỉ số. {vitalsError}</p>
            <button type="button" className="dr-btn dr-btn--soft dr-btn--sm"
              onClick={() => setRetry(value => ({ ...value, vitals: value.vitals + 1 }))}>Thử lại chỉ số</button>
          </div>
        ) : <>
          <div className="dr-overview-vitals">
            <div className="dr-overview-metric dr-overview-metric--hr">
              <span className="dr-overview-metric-label"><Icon name="activity" size={16} />Nhịp tim</span>
              <div className="dr-overview-reading"><strong>{vital?.heartRate ?? '—'}</strong><span>bpm</span></div>
              {vital?.heartRate != null && <small>Chỉ số đã lưu</small>}
            </div>
            <div className="dr-overview-metric dr-overview-metric--spo2">
              <span className="dr-overview-metric-label"><Icon name="heart" size={16} />SpO₂</span>
              <div className="dr-overview-reading"><strong>{vital?.spo2 ?? '—'}</strong><span>%</span></div>
              {vital?.spo2 != null && <small>Chỉ số đã lưu</small>}
            </div>
          </div>
          <p className="dr-overview-muted dr-overview-measured">
            {vital ? `Đo lúc ${formatClinicDate(vital.measuredAt, true)}` : 'Chưa có chỉ số đã lưu cho bệnh nhân này.'}
          </p>
        </>}
      </section>

      <section className="dr-card dr-overview-card" aria-labelledby="overview-adherence">
        <div className="dr-section__head">
          <h3 id="overview-adherence">Tuân thủ thuốc</h3>
          <button type="button" className="dr-link-btn" onClick={() => onTabChange('rx')}>Xem đơn thuốc →</button>
        </div>
        {adherenceLoading ? <p className="dr-overview-muted" role="status">Đang tải thống kê...</p> : adherenceError ? (
          <div className="dr-overview-error" role="alert">
            <p>Không tải được thống kê. {adherenceError}</p>
            <button type="button" className="dr-btn dr-btn--soft dr-btn--sm"
              onClick={() => setRetry(value => ({ ...value, adherence: value.adherence + 1 }))}>Thử lại thống kê</button>
          </div>
        ) : adherence && <>
          <p className="dr-overview-muted">30 ngày · {formatClinicDate(adherence.from)} – {formatClinicDate(adherence.to)}</p>
          <div className="dr-overview-rate-row">
            <strong className="dr-overview-rate">{completedDoses > 0
              ? `${rate.toLocaleString('vi-VN', { maximumFractionDigits: 0 })}%` : '—'}</strong>
            <span className="dr-overview-muted">{completedDoses > 0
              ? `${adherence.takenDoses} / ${completedDoses} cữ đã có kết quả` : 'Chưa có dữ liệu tuân thủ'}</span>
          </div>
          {completedDoses > 0 && <div className="dr-overview-progress" role="meter"
            aria-label="Tỷ lệ tuân thủ dùng thuốc" aria-valuemin={0} aria-valuemax={100} aria-valuenow={rate}>
            <span style={{ width: `${rate}%` }} />
          </div>}
          <div className="dr-overview-counts">
            <div className="dr-overview-count dr-overview-count--taken"><span>Đã uống</span><strong>{adherence.takenDoses}</strong></div>
            <div className="dr-overview-count dr-overview-count--missed"><span>Bỏ lỡ</span><strong>{adherence.missedDoses}</strong></div>
            <div className="dr-overview-count"><span>Chờ uống</span><strong>{adherence.pendingDoses}</strong></div>
          </div>
        </>}
      </section>

      <section className="dr-card dr-overview-card dr-overview-appointment" aria-labelledby="overview-appointment">
        <div className="dr-section__head">
          <h3 id="overview-appointment">Lịch khám tới</h3>
          <button type="button" className="dr-link-btn" onClick={() => onTabChange('history')}>Lịch sử khám →</button>
        </div>
        {appointmentLoading ? <p className="dr-overview-muted" role="status">Đang tải lịch khám...</p> : appointmentError ? (
          <div className="dr-overview-error" role="alert">
            <p>Không tải được lịch khám. {appointmentError}</p>
            <button type="button" className="dr-btn dr-btn--soft dr-btn--sm"
              onClick={() => setRetry(value => ({ ...value, appointment: value.appointment + 1 }))}>Thử lại lịch khám</button>
          </div>
        ) : appointment ? (
          <div className="dr-overview-visit">
            <span className="dr-overview-calendar"><Icon name="calendar" size={23} /></span>
            <div className="dr-overview-visit-info">
              <strong>{appointment.start.slice(0, 10) === today
                ? `Hôm nay · ${appointment.start.slice(11, 16)}` : formatClinicDate(appointment.start, true)}</strong>
              <p>{appointment.doctorName ? `BS. ${appointment.doctorName}` : 'Chưa ghi nhận bác sĩ'}</p>
            </div>
            <button type="button" className="dr-btn dr-btn--soft dr-btn--sm"
              onClick={() => navigate(`/doctor/appointments/${appointment.appointmentId}`)}>Mở buổi khám</button>
          </div>
        ) : <p className="dr-overview-muted">Chưa có lịch khám sắp tới.</p>}
      </section>
    </div>
  )
}

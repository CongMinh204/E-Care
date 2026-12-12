import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchPatientProfile } from '../api/common/patients'
import { fetchMyAppointments } from '../api/doctor/appointments'
import { doctorApi, type DoctorAlert, type VitalReading } from '../api/doctor/doctorApi'
import { errorMessage, useI18n } from '../i18n/context'
import type { AppointmentRow } from '../types/appointment'
import type { PatientProfile } from '../types/clinical'
import type { PatientTabKey } from './doctorFormat'

interface Props {
  patientId: string
  onTabChange: (tab: PatientTabKey) => void
}

function formatGender(gender: string) {
  if (gender === 'Male') return 'Nam'
  if (gender === 'Female') return 'Nữ'
  return gender || '-'
}

function formatDate(isoDate: string) {
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

function formatTime(epochMs: number) {
  const d = new Date(epochMs)
  const hh = String(d.getHours()).padStart(2, '0')
  const mm = String(d.getMinutes()).padStart(2, '0')
  return `${hh}:${mm}`
}

function formatApptDateTime(isoLocal: string) {
  const [datePart = '', timePart = ''] = isoLocal.split('T')
  return `${formatDate(datePart)} · ${timePart.slice(0, 5)}`
}

function hrStatus(hr: number): { label: string; tone: 'green' | 'amber' | 'red' } {
  if (hr < 50 || hr > 110) return { label: 'Bất thường', tone: 'red' }
  if (hr < 60 || hr > 100) return { label: 'Hơi cao', tone: 'amber' }
  return { label: 'Bình thường', tone: 'green' }
}

function spo2Status(spo2: number): { label: string; tone: 'green' | 'amber' | 'red' } {
  if (spo2 < 90) return { label: 'Nguy hiểm', tone: 'red' }
  if (spo2 < 95) return { label: 'Hơi thấp', tone: 'amber' }
  return { label: 'Bình thường', tone: 'green' }
}

/** Doctor patient overview tab (UC-13), 2-column layout matching prototype. */
export default function PatientOverviewTab({ patientId, onTabChange }: Props) {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [openAlert, setOpenAlert] = useState<DoctorAlert | null>(null)
  const [latestVital, setLatestVital] = useState<VitalReading | null>(null)
  const [nextAppt, setNextAppt] = useState<AppointmentRow | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    let active = true
    fetchPatientProfile(patientId)
      .then((data) => {
        if (!active) return
        setProfile(data)
        setError('')
      })
      .catch((err) => {
        if (active) setError(errorMessage(t, err))
      })

    doctorApi.listAlerts()
      .then((alerts) => {
        if (!active) return
        const found = alerts.find((a) => a.patient.id === patientId && a.status === 'OPEN') ?? null
        setOpenAlert(found)
      })
      .catch(() => { if (active) setOpenAlert(null) })

    doctorApi.listVitals(patientId)
      .then((list) => {
        if (!active) return
        setLatestVital(list.length > 0 ? list[list.length - 1] : null)
      })
      .catch(() => { if (active) setLatestVital(null) })

    fetchMyAppointments('ALL', { q: '', page: 0, size: 100 })
      .then((res) => {
        if (!active) return
        const now = Date.now()
        const pid = Number(patientId)
        const upcoming = res.items
          .filter((a) => a.patientId === pid && a.status === 'Booked' && new Date(a.start).getTime() >= now)
          .sort((a, b) => new Date(a.start).getTime() - new Date(b.start).getTime())
        setNextAppt(upcoming[0] ?? null)
      })
      .catch(() => { if (active) setNextAppt(null) })

    return () => { active = false }
  }, [patientId, t])

  if (error) {
    return <div className="dr-card dr-section dr-msg dr-msg--err">{error}</div>
  }

  if (!profile) {
    return <div className="dr-card dr-section">Đang tải hồ sơ bệnh nhân...</div>
  }

  const hrBadge = latestVital ? hrStatus(latestVital.hr) : null
  const spo2Badge = latestVital ? spo2Status(latestVital.spo2) : null

  return (
    <div className="dr-cols">
      {/* Left column: Personal information (M4, matches prototype) */}
      <div className="dr-card dr-section">
        <div className="dr-section__head">
          <h3>Thông tin cá nhân</h3>
        </div>

        <div className="dr-kv">
          <div className="dr-kv__row">
            <span>Ngày sinh</span>
            <strong>{formatDate(profile.dateOfBirth)}</strong>
          </div>
          <div className="dr-kv__row">
            <span>Giới tính</span>
            <strong>{formatGender(profile.gender)}</strong>
          </div>
          <div className="dr-kv__row">
            <span>Địa chỉ</span>
            <strong>{profile.address ?? '-'}</strong>
          </div>
          <div className="dr-kv__row">
            <span>Liên hệ khẩn cấp</span>
            <strong>{profile.emergencyContact ?? '-'}</strong>
          </div>
          <div className="dr-kv__row">
            <span>Tình trạng nền</span>
            <strong>{profile.healthBackground ?? '-'}</strong>
          </div>
          <div className="dr-kv__row">
            <span>Người nhà liên kết</span>
            <strong>{profile.linkedFamilyCount ?? 0} người</strong>
          </div>
        </div>
      </div>

      {/* Right column: Read-only summary cards matching prototype (M2 alerts/vitals + M3 upcoming appointment) */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        {openAlert && (
          <div className="dr-alert-banner">
            <div className="dr-alert-banner__body">
              <span className="dr-alert-banner__icon" aria-hidden="true">⚠</span>
              <div>
                <span className="dr-alert-banner__title">Cần chú ý</span>
                <span className="dr-alert-banner__sub">{openAlert.title}, đang mở</span>
              </div>
            </div>
            <button type="button" className="dr-btn dr-btn--danger" onClick={() => navigate('/doctor/alerts')}>
              Xử lý cảnh báo
            </button>
          </div>
        )}

        <div className="dr-card dr-section">
          <div className="dr-section__head">
            <h3>Chỉ số mới nhất</h3>
            <button type="button" className="dr-link-btn" onClick={() => onTabChange('vitals')}>
              Xem biểu đồ
            </button>
          </div>

          <div className="dr-vitals-grid">
            <div className="dr-vital-box dr-vital-box--hr">
              <span className="dr-vital-box__label">Nhịp tim</span>
              <div className="dr-vital-box__val">
                {latestVital ? latestVital.hr : '—'}<small>bpm</small>
              </div>
              <div>
                <span className={`dr-chip dr-chip--${hrBadge ? hrBadge.tone : 'grey'}`}>
                  <i />{hrBadge ? hrBadge.label : 'Chưa có dữ liệu'}
                </span>
              </div>
            </div>

            <div className="dr-vital-box dr-vital-box--spo2">
              <span className="dr-vital-box__label">SpO₂</span>
              <div className="dr-vital-box__val">
                {latestVital ? latestVital.spo2 : '—'}<small>%</small>
              </div>
              <div>
                <span className={`dr-chip dr-chip--${spo2Badge ? spo2Badge.tone : 'grey'}`}>
                  <i />{spo2Badge ? spo2Badge.label : 'Chưa có dữ liệu'}
                </span>
              </div>
            </div>

            <div className="dr-vital-box dr-vital-box--bp">
              <span className="dr-vital-box__label">Huyết áp</span>
              <div className="dr-vital-box__val">
                —<small>mmHg</small>
              </div>
              <div>
                <span className="dr-chip dr-chip--grey"><i />Chưa có dữ liệu</span>
              </div>
            </div>

            <div className="dr-vital-box dr-vital-box--temp">
              <span className="dr-vital-box__label">Nhiệt độ</span>
              <div className="dr-vital-box__val">
                —<small>°C</small>
              </div>
              <div>
                <span className="dr-chip dr-chip--grey"><i />Chưa có dữ liệu</span>
              </div>
            </div>
          </div>

          <p className="dr-foot">
            {latestVital ? `Đo lúc ${formatTime(latestVital.t)} từ đồng hồ` : 'Chưa có dữ liệu đo từ đồng hồ'}
          </p>
        </div>

        <div className="dr-card dr-section">
          <div className="dr-section__head">
            <h3>Lịch khám tới</h3>
          </div>
          {nextAppt ? (
            <button
              type="button"
              className="dr-appt-row"
              onClick={() => navigate(`/doctor/appointments/${nextAppt.appointmentId}`)}
            >
              <span className="dr-appt-row__icon" aria-hidden="true">📅</span>
              <span>
                <strong>{formatApptDateTime(nextAppt.start)}</strong>
                <small>BS. {nextAppt.doctorName}</small>
              </span>
            </button>
          ) : (
            <p className="dr-detail__meta">Chưa có lịch khám sắp tới.</p>
          )}
        </div>
      </div>
    </div>
  )
}

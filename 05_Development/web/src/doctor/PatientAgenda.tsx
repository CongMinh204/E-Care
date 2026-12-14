import { lazy, Suspense, useEffect, useState } from 'react'
import { ApiError } from '../api/client'
import { fetchLatestVitals, fetchMedicalRecord } from '../api/doctor/medicalRecord'
import { useI18n, errorMessage } from '../i18n/context'
import { getReviewErrorMessage } from './clinicalErrors'
import type { DoctorPatientSummary, ReviewAction } from '../api/doctor/patients'
import { Icon } from '../components/Icon'
import type { LatestVitals, MedicalRecord } from '../types/clinical'
import { AgendaDialog, type AgendaAction } from './AgendaDialog'
import { Avatar } from './DoctorUi'
import { formatClinicDate, formatNextAppointment, patientGender } from './patientList'
import '../css/patientAgenda.css'

const PatientVideoCallDialog = lazy(() => import('./PatientVideoCallDialog').then(module => ({ default: module.PatientVideoCallDialog })))

const pulseMax = 120
const spo2Min = 94

interface Props {
  patient: DoctorPatientSummary
  now: string
  onReview: (patient: DoctorPatientSummary, action: ReviewAction, note?: string) => Promise<void>
  onProfile: () => void
  onCall: () => void
  onAlerts: () => void
}

export function PatientAgenda({ patient, now, onReview, onProfile, onCall, onAlerts }: Props) {
  const { patientId, patientCode, fullName, phone, age, gender } = patient
  const [video, setVideo] = useState(false)
  const [action, setAction] = useState<AgendaAction>()
  const { t } = useI18n()
  const [saving, setSaving] = useState(false)
  const [reviewError, setReviewError] = useState('')
  const review = patient.review

  async function changeReview(target: DoctorPatientSummary, command: ReviewAction, note?: string) {
    if (saving) return
    setSaving(true)
    setReviewError('')
    try {
      await onReview(target, command, note)
      setAction(undefined)
    } catch (error) {
      setReviewError(getReviewErrorMessage(error) ?? errorMessage(t, error))
    } finally {
      setSaving(false)
    }
  }

  function openPin() {
    setReviewError('')
    setAction('pin')
  }

  const [record, setRecord] = useState<MedicalRecord | null>(null)
  const [recordError, setRecordError] = useState('')
  const [recordRetry, setRecordRetry] = useState(0)
  const [reading, setReading] = useState<LatestVitals | null>()
  const [vitalsError, setVitalsError] = useState(false)
  const [vitalsRetry, setVitalsRetry] = useState(0)

  useEffect(() => {
    let active = true
    fetchMedicalRecord(String(patientId)).then(data => {
      if (!active) return
      if (data.patientId !== patientId) throw Error('Unexpected patient record')
      setRecord(data)
      setRecordError('')
    }).catch(error => {
      if (!active) return
      setRecord(null)
      setRecordError(error instanceof ApiError && error.status === 404
        ? 'Chưa có hồ sơ y tế.' : 'Không tải được hồ sơ.')
    })
    return () => { active = false }
  }, [patientId, patient.lastCompletedAt, recordRetry])

  useEffect(() => {
    let active = true
    let pending = false
    async function refresh() {
      if (document.hidden || pending) return
      pending = true
      try {
        const data = await fetchLatestVitals(String(patientId))
        if (!active) return
        if (data && data.patientId !== patientId) throw Error('Unexpected patient reading')
        setReading(data)
        setVitalsError(false)
      } catch {
        if (active) {
          setReading(null)
          setVitalsError(true)
        }
      } finally {
        pending = false
      }
    }
    void refresh()
    const timer = window.setInterval(refresh, 10_000)
    document.addEventListener('visibilitychange', refresh)
    return () => {
      active = false
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [patientId, vitalsRetry])

  const visit = record?.appointments.filter(a => a.status === 'Completed')
    .sort((a, b) => b.scheduledStart.localeCompare(a.scheduledStart) || b.appointmentId - a.appointmentId)[0]
  const pulse = reading?.heartRate
  const spo2 = reading?.spo2
  const name = fullName || patientCode
  const alertLabel = patient.hasCriticalAlert ? 'Cảnh báo nghiêm trọng' : 'Cảnh báo cần chú ý'

  return (
    <aside className="ag-card ag-panel" aria-label="Thông tin bệnh nhân">
      <div className="ag-flex ag-identity">
        <Avatar name={name} size={46} />
        <div>
          <h2>{name}</h2>
          <small>{patientCode} · {patientGender(gender)}{age != null && ` · ${age} tuổi`}</small>
          <small>{phone || 'Chưa có số điện thoại'}</small>
        </div>
        <div className="ag-actions">
          <button onClick={onCall}><Icon name="phone" size={17} />Gọi điện</button>
          <button className="primary" onClick={() => setVideo(true)}><Icon name="cam" size={17} />Gọi video</button>
        </div>
      </div>
      <div className="ag-body">
        {(patient.hasCriticalAlert || patient.hasWarningAlert) && (
          <button className={patient.hasCriticalAlert ? 'red ag-alert' : 'orange ag-alert'}
            aria-label={alertLabel} onClick={onAlerts}>
            <Icon name="alert" size={16} />{alertLabel}<Icon name="chevronRight" size={15} />
          </button>
        )}
        <section className="ag-observations">
          <div className="ag-flex">
            <h3>Sinh hiệu gần nhất</h3>
            {reading && <small><Icon name="clock" size={15} /> {formatClinicDate(reading.measuredAt, true)}</small>}
          </div>
          {vitalsError ? (
            <p>Không tải được sinh hiệu. <button className="link" onClick={() => setVitalsRetry(n => n + 1)}>Thử lại</button></p>
          ) : reading ? (
            <div className="ag-vitals">
              <div>
                <b><Icon name="activity" size={18} /> Nhịp tim</b>
                <div className="ag-reading">
                  <strong>{pulse ?? '—'}</strong><small>bpm</small>
                  {pulse != null && pulse > 0 && (pulse > pulseMax
                    ? <span className="red">↑ Vượt {pulse - pulseMax} bpm</span>
                    : <span className="green">Trong ngưỡng</span>)}
                </div>
              </div>
              <div>
                <b><Icon name="drop" size={18} /> SpO₂</b>
                <div className="ag-reading">
                  <strong>{spo2 ?? '—'}</strong><small>%</small>
                  {spo2 != null && spo2 > 0 && (spo2 < spo2Min
                    ? <span className="orange">↓ Thấp hơn {spo2Min - spo2} điểm %</span>
                    : <span className="green">Trong ngưỡng</span>)}
                </div>
              </div>
            </div>
          ) : <small>{reading === undefined ? 'Đang tải sinh hiệu…' : 'Chưa có số đo'}</small>}
        </section>
        <div className="ag-flex">
          <h3>Hồ sơ y tế</h3>
          <button className="link" onClick={onProfile}>Xem hồ sơ <span aria-hidden="true">›</span></button>
        </div>
        <dl>
          <dt>Bệnh nền</dt><dd>{patient.activeConditions.join(' · ') || 'Chưa ghi nhận'}</dd>
          {patient.nextBookedAt && <>
            <dt>Lịch đã đặt</dt><dd>{formatNextAppointment(patient.nextBookedAt, patient.hasBookedToday)}</dd>
          </>}
        </dl>
        {recordError ? (
          <p><span>{recordError}</span> <button className="link" onClick={() => setRecordRetry(n => n + 1)}>Thử lại</button></p>
        ) : !record ? <small>Đang tải hồ sơ…</small> : (
          <>
            <dl>
              <dt>Dị ứng cần lưu ý</dt><dd>{record.allergies || 'Chưa ghi nhận'}</dd>
              <dt>Chẩn đoán trước đây</dt><dd>{record.pastDiagnoses || 'Chưa ghi nhận'}</dd>
            </dl>
            <h3>Lần khám gần nhất</h3>
            {visit ? (
              <dl>
                <dt>Thời gian</dt><dd>{formatClinicDate(visit.scheduledStart, true)}</dd>
                <dt>Bác sĩ khám</dt><dd>{visit.doctorName || 'Chưa ghi nhận'}</dd>
                <dt>Kết luận</dt><dd>{visit.conclusion || 'Chưa ghi nhận'}</dd>
                <dt>Đề nghị tái khám</dt><dd>{visit.suggestedReexamDate ? formatClinicDate(visit.suggestedReexamDate) : 'Chưa hẹn'}</dd>
              </dl>
            ) : <small>Chưa ghi nhận lần khám hoàn tất.</small>}
          </>
        )}
        {review && (
          <div className={review.completedAt ? 'ag-pin is-done' : 'ag-pin'}>
            <div className="ag-flex">
              <b>{review.completedAt ? 'Đã rà soát lúc ' : 'Đã ghim lúc '}
                {(review.completedAt ?? review.pinnedAt).slice(11, 16)}</b>
              {!review.completedAt && <>
                <button className="link" disabled={saving} onClick={openPin}>Sửa ghim</button>
                <button className="link" disabled={saving} onClick={() => changeReview(patient, 'remove')}>Bỏ ghim</button>
              </>}
            </div>
            {review.appointmentId !== patient.lastCompletedAppointmentId &&
              <small>Lần khám đã ghim · {formatClinicDate(review.visitAt, true)}</small>}
            {review.note && <div className="ag-note">{review.note}</div>}
          </div>
        )}
        {reviewError && action !== 'pin' && <p role="alert">{reviewError}</p>}
      </div>
      {(patient.lastCompletedAt || patient.nextBookedAt) && (
        <div className="ag-actions ag-footer">
          {patient.lastCompletedAppointmentId && !review && (
            <button disabled={saving} onClick={openPin}>
              <Icon name="flag" size={17} />Ghim rà soát
            </button>
          )}
          <button onClick={() => setAction('remind')}>
            <Icon name="bell" size={17} />{patient.lastCompletedAt ? 'Nhắc tái khám' : 'Nhắc lịch khám'}
          </button>
          {review && (
            <button className="primary" disabled={saving}
              onClick={() => changeReview(patient, review.completedAt ? 'reopen' : 'complete')}>
              {!review.completedAt && <Icon name="check" size={17} />}
              {review.completedAt ? 'Mở lại rà soát' : 'Đã rà soát'}
            </button>
          )}
        </div>
      )}
      {video && <Suspense fallback={<p role="status">Đang mở cuộc gọi…</p>}><PatientVideoCallDialog key={patientId} patientId={patientId} name={name} close={() => setVideo(false)} /></Suspense>}
      {action && (
        <AgendaDialog action={action} patient={patient} now={now} saving={saving} error={reviewError}
          onSave={(target, note) => changeReview(target, 'save', note)}
          close={() => { setAction(undefined); setReviewError('') }} />
      )}
    </aside>
  )
}

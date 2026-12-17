import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import {
  fetchPatientThresholds,
  fetchThresholdPatients,
  resetPatientThresholds,
  savePatientThresholds,
  type PatientThresholds,
} from '../api/doctor/thresholds'
import { errorMessage } from '../i18n/errors'
import { DEFAULT_THRESHOLDS, THRESHOLD_FIELDS, thresholdErrors, type ThresholdField } from './thresholdForm'

const watchText = (p: PatientThresholds) => p.deviceUid ?? 'Chưa đeo đồng hồ'
const ageText = (p: PatientThresholds) => (p.age == null ? '—' : `${String(p.age)} tuổi`)

function UsedThresholds({ p }: { p: PatientThresholds }) {
  return (
    <span className="dr-th-used">
      <span>{`Nhịp tim ${String(p.heartRateLow)}–${String(p.heartRateHigh)} bpm · SpO₂ từ ${String(p.spo2Low)}%`}</span>
      <span className={p.personal ? 'dr-chip dr-chip--blue' : 'dr-chip dr-chip--grey'}>
        {p.personal ? 'Ngưỡng riêng' : 'Mặc định'}
      </span>
    </span>
  )
}

/** DR_CauHinhNguong: the doctor's patients, the watch each one wears and the thresholds in use. */
export function ThresholdListPage() {
  const navigate = useNavigate()
  const [patients, setPatients] = useState<PatientThresholds[] | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetchThresholdPatients()
      .then((list) => alive && setPatients(list))
      .catch((e: unknown) => alive && setError(errorMessage(e)))
    return () => {
      alive = false
    }
  }, [])

  return (
    <div className="dr-page">
      <div className="dr-card dr-table-card dr-th-card">
        {error && <div className="dr-msg dr-msg--err dr-th-pad">{error}</div>}
        {!error && patients === null && <div className="dr-empty">Đang tải...</div>}
        {patients?.length === 0 && <div className="dr-empty">Bạn chưa phụ trách bệnh nhân nào.</div>}
        {patients && patients.length > 0 && (
          <div className="dr-table-wrap">
            <table className="dr-table">
              <thead>
                <tr>
                  <th>Bệnh nhân</th>
                  <th>Tuổi</th>
                  <th>ID đồng hồ</th>
                  <th>Ngưỡng đang dùng</th>
                  <th className="dr-table__right">Thao tác</th>
                </tr>
              </thead>
              <tbody>
                {patients.map((p) => (
                  <tr key={p.patientId}>
                    <td>
                      <div className="dr-th-name">{p.fullName}</div>
                      <div className="dr-muted dr-th-code">{p.patientCode}</div>
                    </td>
                    <td className="dr-nowrap">{ageText(p)}</td>
                    <td className={p.deviceUid ? 'dr-nowrap dr-th-watch' : 'dr-nowrap dr-muted'}>{watchText(p)}</td>
                    <td>
                      <UsedThresholds p={p} />
                    </td>
                    <td className="dr-table__right dr-nowrap">
                      <button
                        type="button"
                        className="dr-btn dr-btn--soft dr-btn--sm"
                        onClick={() => navigate(`/doctor/thresholds/${String(p.patientId)}`)}
                      >
                        Cấu hình ngưỡng
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  )
}

type Values = Record<ThresholdField, string>
const toValues = (p: PatientThresholds): Values => ({
  heartRateLow: String(p.heartRateLow),
  heartRateHigh: String(p.heartRateHigh),
  spo2Low: String(p.spo2Low),
})

/** Threshold settings of one patient: low and high heart rate, low SpO2. */
export function ThresholdDetailPage() {
  const navigate = useNavigate()
  const patientId = Number(useParams().patientId)
  const [loaded, setLoaded] = useState<{ id: number; patient: PatientThresholds } | null>(null)
  const [values, setValues] = useState<Values | null>(null)
  const [loadError, setLoadError] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [saved, setSaved] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [touched, setTouched] = useState(false)

  useEffect(() => {
    let alive = true
    fetchPatientThresholds(patientId)
      .then((p) => {
        if (!alive) return
        setLoaded({ id: patientId, patient: p })
        setValues(toValues(p))
      })
      .catch((e: unknown) => alive && setLoadError(errorMessage(e)))
    return () => {
      alive = false
    }
  }, [patientId])

  const back = (
    <button type="button" className="dr-btn dr-btn--soft dr-btn--sm dr-th-back" onClick={() => navigate('/doctor/thresholds')}>
      ← Danh sách bệnh nhân
    </button>
  )
  const patient = loaded?.id === patientId ? loaded.patient : null
  if (loadError) {
    return (
      <div className="dr-page">
        {back}
        <div className="dr-msg dr-msg--err">{loadError}</div>
      </div>
    )
  }
  if (!patient || !values) {
    return (
      <div className="dr-page">
        {back}
        <div className="dr-empty">Đang tải...</div>
      </div>
    )
  }

  const problems = thresholdErrors(values)
  const valid = Object.keys(problems).length === 0
  const unchanged =
    patient.personal &&
    values.heartRateLow.trim() === String(patient.heartRateLow) &&
    values.heartRateHigh.trim() === String(patient.heartRateHigh) &&
    values.spo2Low.trim() === String(patient.spo2Low)

  const apply = (next: PatientThresholds, message: string) => {
    setLoaded({ id: patientId, patient: next })
    setValues(toValues(next))
    setTouched(false)
    setSaved(message)
  }

  const save = async () => {
    setTouched(true)
    setSaved(null)
    setError(null)
    if (!valid) return
    setBusy(true)
    try {
      const next = await savePatientThresholds(patientId, {
        heartRateLow: Number(values.heartRateLow),
        heartRateHigh: Number(values.heartRateHigh),
        spo2Low: Number(values.spo2Low),
      })
      apply(next, 'Đã lưu ngưỡng riêng. Đồng hồ áp dụng ngay cho các lần đo tiếp theo.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const reset = async () => {
    if (!window.confirm('Bỏ ngưỡng riêng và dùng lại ngưỡng mặc định cho bệnh nhân này?')) return
    setSaved(null)
    setError(null)
    setBusy(true)
    try {
      apply(await resetPatientThresholds(patientId), 'Đã chuyển về ngưỡng mặc định.')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="dr-page">
      {back}
      <div className="dr-card dr-th-detail">
        <div className="dr-th-head">
          <div>
            <h3>{patient.fullName}</h3>
            <div className="dr-muted">
              {`${patient.patientCode} · ${ageText(patient)} · Đồng hồ: ${watchText(patient)}`}
            </div>
          </div>
          <UsedThresholds p={patient} />
        </div>

        {!patient.deviceUid && (
          <div className="dr-th-note">
            Bệnh nhân chưa đeo đồng hồ. Ngưỡng vẫn được lưu và áp dụng khi đồng hồ được gán cho bệnh nhân.
          </div>
        )}

        <div className="dr-th-fields">
          {THRESHOLD_FIELDS.map((field) => {
            const problem = touched || values[field.key] !== '' ? problems[field.key] : undefined
            return (
              <label key={field.key} className="dr-field">
                <span className="dr-label">{field.label}</span>
                <span className="dr-th-input">
                  <input
                    className="dr-input"
                    type="number"
                    inputMode="numeric"
                    min={field.min}
                    max={field.max}
                    step={1}
                    value={values[field.key]}
                    aria-invalid={problem ? true : undefined}
                    disabled={busy}
                    onChange={(e) => {
                      setSaved(null)
                      setValues({ ...values, [field.key]: e.target.value })
                    }}
                  />
                  <span className="dr-th-unit">{field.unit}</span>
                </span>
                <small className="dr-muted">
                  {`${field.help} Mặc định: ${String(DEFAULT_THRESHOLDS[field.key])} ${field.unit}.`}
                </small>
                {problem && <span className="dr-msg dr-msg--err">{problem}</span>}
              </label>
            )
          })}
        </div>

        {error && <div className="dr-msg dr-msg--err">{error}</div>}
        {saved && <div className="dr-msg dr-msg--ok">{saved}</div>}
        <div className="dr-actions">
          <button type="button" className="dr-btn" disabled={busy || unchanged} onClick={save}>
            {busy ? 'Đang lưu...' : 'Lưu ngưỡng'}
          </button>
          {patient.personal && (
            <button type="button" className="dr-btn dr-btn--soft" disabled={busy} onClick={reset}>
              Dùng ngưỡng mặc định
            </button>
          )}
        </div>
      </div>
    </div>
  )
}

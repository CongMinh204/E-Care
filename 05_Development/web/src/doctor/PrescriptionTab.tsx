import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import { fetchMedicalRecord } from '../api/doctor/medicalRecord'
import {
  createPrescription,
  fetchMedicationAdherence,
  fetchPrescriptions,
  stopPrescription,
  updatePrescription,
} from '../api/doctor/prescription'
import { errorMessage, useI18n } from '../i18n/context'
import type {
  AppointmentSummary,
  MedicationAdherence,
  Prescription,
  PrescriptionItemRequest,
} from '../types/clinical'
import { Chip } from './DoctorUi'

interface Props {
  patientId: string
}

function formatDate(isoDate: string) {
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

function statusChip(status: string) {
  if (status === 'Active') return <Chip tone="green">Đang dùng</Chip>
  if (status === 'Completed') return <Chip tone="blue">Hoàn thành</Chip>
  return <Chip tone="grey">Đã dừng</Chip>
}

/** Doctor prescription & medication adherence tab (UC-18, UC-19, UC-22), 2-column layout matching prototype. */
export default function PrescriptionTab({ patientId }: Props) {
  const { t } = useI18n()

  const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [adherence, setAdherence] = useState<MedicationAdherence | null>(null)
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Mode: 'append' adds a medicine to the selected Active prescription; 'new' creates a new prescription
  const [mode, setMode] = useState<'append' | 'new'>('append')

  // New prescription header fields (only used when mode === 'new')
  const [appointmentId, setAppointmentId] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState('')

  // Medicine item fields (matching prototype right panel)
  const [medicineName, setMedicineName] = useState('')
  const [dosage, setDosage] = useState('')
  const [unit, setUnit] = useState('mg')
  const [frequencyPerDay, setFrequencyPerDay] = useState('1')
  const [scheduleTimes, setScheduleTimes] = useState('07:30')
  const [durationDays, setDurationDays] = useState('30')
  const [instructions, setInstructions] = useState('')

  useEffect(() => {
    Promise.all([
      fetchPrescriptions(patientId),
      fetchMedicationAdherence(patientId),
      fetchMedicalRecord(patientId).catch((err) => {
        if (err instanceof ApiError && err.status === 404) return null
        throw err
      }),
    ])
      .then(([rxList, adh, record]) => {
        setPrescriptions(rxList)
        setAdherence(adh)
        setAppointments(record ? record.appointments : [])

        const activeRx = rxList.find((r) => r.status === 'Active') ?? rxList[0] ?? null
        setSelectedId(activeRx ? activeRx.prescriptionId : null)
        setMode(activeRx && activeRx.status === 'Active' ? 'append' : 'new')

        if (record && record.appointments.length > 0) {
          setAppointmentId(String(record.appointments[0].appointmentId))
        }
        setError('')
      })
      .catch((err) => {
        setError(errorMessage(t, err))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [patientId, t])

  const selectedRx = prescriptions.find((p) => p.prescriptionId === selectedId) ?? null

  function clearMedicineForm() {
    setMedicineName('')
    setDosage('')
    setUnit('mg')
    setFrequencyPerDay('1')
    setScheduleTimes('07:30')
    setDurationDays('30')
    setInstructions('')
  }

  async function refreshAdherence() {
    try {
      const adh = await fetchMedicationAdherence(patientId)
      setAdherence(adh)
    } catch {
      // ignore adherence refresh error
    }
  }

  async function handleAddMedicine(e: FormEvent) {
    e.preventDefault()
    if (medicineName.trim() === '' || dosage.trim() === '') return

    const newItem: PrescriptionItemRequest = {
      medicineName: medicineName.trim(),
      dosage: dosage.trim(),
      unit: unit.trim() || 'mg',
      frequencyPerDay: Number(frequencyPerDay) || 1,
      scheduleTimes: scheduleTimes.trim(),
      durationDays: Number(durationDays) || 1,
      instructions: instructions.trim() || null,
    }

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      if (mode === 'append' && selectedRx && selectedRx.status === 'Active') {
        const existingItems: PrescriptionItemRequest[] = selectedRx.items.map((item) => ({
          medicineName: item.medicineName,
          dosage: item.dosage,
          unit: item.unit,
          frequencyPerDay: item.frequencyPerDay,
          scheduleTimes: item.scheduleTimes,
          durationDays: item.durationDays,
          instructions: item.instructions,
        }))

        const updated = await updatePrescription(selectedRx.prescriptionId, {
          diagnosis: selectedRx.diagnosis,
          startDate: selectedRx.startDate,
          endDate: selectedRx.endDate,
          notes: selectedRx.notes,
          items: [...existingItems, newItem],
        })
        setPrescriptions(prescriptions.map((p) => (p.prescriptionId === updated.prescriptionId ? updated : p)))
        setSuccess('Đã thêm thuốc vào đơn đang dùng.')
      } else {
        if (appointmentId.trim() === '') {
          setError('Vui lòng chọn hoặc nhập mã lịch khám.')
          setSaving(false)
          return
        }
        const created = await createPrescription({
          patientId: Number(patientId),
          appointmentId: Number(appointmentId),
          diagnosis: diagnosis.trim() || null,
          startDate,
          endDate: endDate || null,
          notes: null,
          items: [newItem],
        })
        setPrescriptions([created, ...prescriptions])
        setSelectedId(created.prescriptionId)
        setMode('append')
        setSuccess('Đã tạo đơn thuốc mới và sinh lịch uống thuốc.')
      }

      clearMedicineForm()
      await refreshAdherence()
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setSaving(false)
    }
  }

  async function handleStopPrescription(rx: Prescription) {
    setError('')
    setSuccess('')
    try {
      const stopped = await stopPrescription(rx.prescriptionId)
      setPrescriptions(prescriptions.map((p) => (p.prescriptionId === stopped.prescriptionId ? stopped : p)))
      setMode('new')
      setSuccess('Đã dừng đơn thuốc và hủy các liều chưa uống trong tương lai.')
      await refreshAdherence()
    } catch (err) {
      setError(errorMessage(t, err))
    }
  }

  if (loading) {
    return <div className="dr-card dr-section">Đang tải đơn thuốc...</div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className="dr-card dr-section dr-msg dr-msg--err">{error}</div>}
      {success && <div className="dr-card dr-section dr-msg dr-msg--ok">{success}</div>}

      <div className="dr-cols dr-cols--rx">
        {/* Left column: Selected prescription table + history + adherence */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {selectedRx ? (
            <div className="dr-card dr-section">
              <div className="dr-section__head">
                <h3>Đơn thuốc {formatDate(selectedRx.startDate)}</h3>
                <div className="dr-actions">
                  {statusChip(selectedRx.status)}
                  {selectedRx.status === 'Active' && (
                    <button type="button" className="dr-btn dr-btn--danger"
                      onClick={() => handleStopPrescription(selectedRx)}>
                      Dừng đơn
                    </button>
                  )}
                </div>
              </div>

              <div className="dr-table-wrap">
                <table className="dr-table">
                  <thead>
                    <tr>
                      <th>Thuốc</th>
                      <th>Liều</th>
                      <th>Số lần/ngày</th>
                      <th>Giờ uống</th>
                      <th>Số ngày</th>
                      <th>Hướng dẫn</th>
                    </tr>
                  </thead>
                  <tbody>
                    {selectedRx.items.map((item) => (
                      <tr key={item.itemId}>
                        <td><strong>{item.medicineName}</strong></td>
                        <td>{item.dosage} {item.unit}</td>
                        <td>{item.frequencyPerDay}</td>
                        <td>{item.scheduleTimes}</td>
                        <td>{item.durationDays}</td>
                        <td>{item.instructions ?? '-'}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <p className="dr-foot">
                Chẩn đoán: {selectedRx.diagnosis ?? '-'}.
                {selectedRx.endDate ? ` Hiệu lực đến ${formatDate(selectedRx.endDate)}.` : ''}
              </p>
            </div>
          ) : (
            <div className="dr-card dr-section dr-empty">
              Bệnh nhân chưa có đơn thuốc nào. Tạo đơn mới ở khung bên phải.
            </div>
          )}

          {/* Switch between prescriptions if more than 1 */}
          {prescriptions.length > 1 && (
            <div className="dr-card dr-section">
              <h3>Các đơn thuốc ({prescriptions.length})</h3>
              <div className="dr-filters">
                {prescriptions.map((p) => (
                  <button key={p.prescriptionId} type="button"
                    className={`dr-pill ${p.prescriptionId === selectedId ? 'dr-pill--on' : ''}`}
                    onClick={() => {
                      setSelectedId(p.prescriptionId)
                      setMode(p.status === 'Active' ? 'append' : 'new')
                    }}>
                    #{p.prescriptionId} · {formatDate(p.startDate)} ({p.status === 'Active' ? 'Đang dùng' : 'Đã dừng'})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Medication adherence summary (UC-22) */}
          {adherence && (
            <div className="dr-card dr-section">
              <div className="dr-section__head">
                <h3>Thống kê tuân thủ uống thuốc (30 ngày gần nhất)</h3>
                <Chip tone={adherence.adherenceRate >= 80 ? 'green' : 'amber'}>
                  {adherence.adherenceRate}% tuân thủ
                </Chip>
              </div>
              <div className="dr-tiles">
                <div className="dr-tile">
                  <div><small>Tổng số liều</small><strong>{adherence.totalDoses}</strong></div>
                </div>
                <div className="dr-tile">
                  <div><small>Đã uống (Taken)</small><strong style={{ color: '#16875a' }}>{adherence.takenDoses}</strong></div>
                </div>
                <div className="dr-tile">
                  <div><small>Bỏ lỡ (Missed)</small><strong style={{ color: '#c0392b' }}>{adherence.missedDoses}</strong></div>
                </div>
                <div className="dr-tile">
                  <div><small>Chờ uống (Pending)</small><strong>{adherence.pendingDoses}</strong></div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right column: Add medicine / New prescription form */}
        <form className="dr-card dr-section" onSubmit={handleAddMedicine}>
          <div className="dr-section__head">
            <h3>{mode === 'append' ? 'Thêm thuốc vào đơn' : 'Kê đơn thuốc mới'}</h3>
            {selectedRx && selectedRx.status === 'Active' && (
              <button type="button" className="dr-btn dr-btn--soft"
                onClick={() => setMode(mode === 'append' ? 'new' : 'append')}>
                {mode === 'append' ? '+ Đơn mới' : 'Thêm vào đơn hiện tại'}
              </button>
            )}
          </div>

          {mode === 'new' && (
            <>
              <div className="dr-field">
                <label className="dr-label" htmlFor="rx-appt">Lịch khám *</label>
                {appointments.length > 0 ? (
                  <select id="rx-appt" className="dr-input" value={appointmentId}
                    onChange={(e) => setAppointmentId(e.target.value)} required>
                    <option value="">Chọn lịch khám</option>
                    {appointments.map((a) => (
                      <option key={a.appointmentId} value={a.appointmentId}>
                        #{a.appointmentId} · {a.scheduledStart.slice(0, 10)} ({a.status})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input id="rx-appt" type="number" className="dr-input" value={appointmentId}
                    onChange={(e) => setAppointmentId(e.target.value)} placeholder="Nhập mã lịch khám" required />
                )}
              </div>

              <div className="dr-field">
                <label className="dr-label" htmlFor="rx-diag">Chẩn đoán</label>
                <input id="rx-diag" className="dr-input" value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)} placeholder="VD: Tăng huyết áp, tiểu đường type 2" />
              </div>

              <div className="dr-form-grid">
                <div className="dr-field">
                  <label className="dr-label" htmlFor="rx-start">Ngày bắt đầu *</label>
                  <input id="rx-start" type="date" className="dr-input" value={startDate}
                    onChange={(e) => setStartDate(e.target.value)} required />
                </div>
                <div className="dr-field">
                  <label className="dr-label" htmlFor="rx-end">Hiệu lực đến</label>
                  <input id="rx-end" type="date" className="dr-input" value={endDate}
                    onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </div>
            </>
          )}

          <div className="dr-field">
            <label className="dr-label" htmlFor="rx-med">Tên thuốc *</label>
            <input id="rx-med" className="dr-input" value={medicineName}
              onChange={(e) => setMedicineName(e.target.value)} placeholder="Nhập tên thuốc" required />
          </div>

          <div className="dr-form-grid">
            <div className="dr-field">
              <label className="dr-label" htmlFor="rx-dosage">Liều *</label>
              <input id="rx-dosage" className="dr-input" value={dosage}
                onChange={(e) => setDosage(e.target.value)} placeholder="VD: 500" required />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="rx-unit">Đơn vị *</label>
              <input id="rx-unit" className="dr-input" value={unit}
                onChange={(e) => setUnit(e.target.value)} placeholder="mg / viên" required />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="rx-freq">Số lần/ngày *</label>
              <input id="rx-freq" type="number" min={1} className="dr-input" value={frequencyPerDay}
                onChange={(e) => setFrequencyPerDay(e.target.value)} required />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="rx-days">Số ngày dùng *</label>
              <input id="rx-days" type="number" min={1} className="dr-input" value={durationDays}
                onChange={(e) => setDurationDays(e.target.value)} required />
            </div>
          </div>

          <div className="dr-field">
            <label className="dr-label" htmlFor="rx-times">Giờ uống (cách nhau bằng dấu phẩy) *</label>
            <input id="rx-times" className="dr-input" value={scheduleTimes}
              onChange={(e) => setScheduleTimes(e.target.value)} placeholder="VD: 07:30 hoặc 08:00,20:00" required />
          </div>

          <div className="dr-field">
            <label className="dr-label" htmlFor="rx-inst">Hướng dẫn</label>
            <input id="rx-inst" className="dr-input" value={instructions}
              onChange={(e) => setInstructions(e.target.value)} placeholder="Sau ăn sáng" />
          </div>

          <button type="submit" className="dr-btn dr-btn--block" disabled={saving || medicineName.trim() === ''}>
            {saving ? 'Đang lưu...' : mode === 'append' ? '+ Thêm vào đơn' : '+ Tạo đơn thuốc'}
          </button>
        </form>
      </div>
    </div>
  )
}

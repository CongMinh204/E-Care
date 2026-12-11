import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import {
  addChronicCondition,
  fetchMedicalRecord,
  updateChronicCondition,
  updateMedicalRecord,
} from '../api/doctor/medicalRecord'
import { errorMessage, useI18n } from '../i18n/context'
import type { AppointmentSummary, ChronicCondition, MedicalRecord } from '../types/clinical'
import { Chip, IconCheck } from './DoctorUi'
import { fmtDay } from './doctorFormat'

interface Props {
  patientId: string
}

const BLOOD_TYPES = ['', 'A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-']

function severityTone(severity: string | null) {
  if (!severity) return 'grey' as const
  const lower = severity.toLowerCase()
  if (lower.includes('nặng') || lower.includes('severe') || lower.includes('high')) return 'red' as const
  if (lower.includes('vừa') || lower.includes('trung') || lower.includes('moderate')) return 'amber' as const
  return 'green' as const
}

/** Doctor medical record & chronic conditions tab (UC-14, UC-15), 2-column layout matching prototype. */
export default function MedicalRecordTab({ patientId }: Props) {
  const { t } = useI18n()

  // Left card: medical record form
  const [bloodType, setBloodType] = useState('')
  const [allergies, setAllergies] = useState('')
  const [heightCm, setHeightCm] = useState('')
  const [weightKg, setWeightKg] = useState('')
  const [pastDiagnoses, setPastDiagnoses] = useState('')

  // Right card: chronic conditions + add form
  const [conditions, setConditions] = useState<ChronicCondition[]>([])
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([])
  const [showAddForm, setShowAddForm] = useState(false)
  const [conditionName, setConditionName] = useState('')
  const [diagnosedDate, setDiagnosedDate] = useState('')
  const [severity, setSeverity] = useState('Nhẹ')
  const [conditionNotes, setConditionNotes] = useState('')

  const [loading, setLoading] = useState(true)
  const [savingRecord, setSavingRecord] = useState(false)
  const [savingCondition, setSavingCondition] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  function fillFromRecord(record: MedicalRecord) {
    setBloodType(record.bloodType ?? '')
    setAllergies(record.allergies ?? '')
    setHeightCm(record.heightCm !== null ? String(record.heightCm) : '')
    setWeightKg(record.weightKg !== null ? String(record.weightKg) : '')
    setPastDiagnoses(record.pastDiagnoses ?? '')
    setConditions(record.chronicConditions)
    setAppointments(record.appointments)
  }

  useEffect(() => {
    fetchMedicalRecord(patientId)
      .then((data) => {
        fillFromRecord(data)
        setError('')
      })
      .catch((err) => {
        if (err instanceof ApiError && err.status === 404) {
          setConditions([])
          setAppointments([])
          setError('')
        } else {
          setError(errorMessage(t, err))
        }
      })
      .finally(() => {
        setLoading(false)
      })
  }, [patientId, t])

  async function handleSaveRecord(e: FormEvent) {
    e.preventDefault()
    setSavingRecord(true)
    setError('')
    setSuccess('')

    try {
      const updated = await updateMedicalRecord(patientId, {
        bloodType: bloodType.trim() || null,
        allergies: allergies.trim() || null,
        heightCm: heightCm.trim() ? Number(heightCm) : null,
        weightKg: weightKg.trim() ? Number(weightKg) : null,
        pastDiagnoses: pastDiagnoses.trim() || null,
      })
      fillFromRecord(updated)
      setSuccess('Đã lưu hồ sơ y tế.')
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setSavingRecord(false)
    }
  }

  async function handleAddCondition(e: FormEvent) {
    e.preventDefault()
    if (conditionName.trim() === '') return

    setSavingCondition(true)
    setError('')
    setSuccess('')

    try {
      const created = await addChronicCondition(patientId, {
        conditionName: conditionName.trim(),
        diagnosedDate: diagnosedDate || null,
        severity: severity.trim() || null,
        notes: conditionNotes.trim() || null,
      })
      setConditions([...conditions, created])
      setConditionName('')
      setDiagnosedDate('')
      setSeverity('Nhẹ')
      setConditionNotes('')
      setShowAddForm(false)
      setSuccess('Đã thêm bệnh mạn tính.')
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setSavingCondition(false)
    }
  }

  async function handleToggleStatus(item: ChronicCondition) {
    setError('')
    setSuccess('')
    const nextStatus = item.status === 'Active' ? 'Resolved' : 'Active'

    try {
      const updated = await updateChronicCondition(item.conditionId, {
        conditionName: item.conditionName,
        diagnosedDate: item.diagnosedDate,
        severity: item.severity,
        notes: item.notes,
        status: nextStatus,
      })
      setConditions(conditions.map((c) => (c.conditionId === updated.conditionId ? updated : c)))
      setSuccess('Đã cập nhật trạng thái bệnh mạn tính.')
    } catch (err) {
      setError(errorMessage(t, err))
    }
  }

  if (loading) {
    return <div className="dr-card dr-section">Đang tải hồ sơ y tế...</div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className="dr-card dr-section dr-msg dr-msg--err">{error}</div>}
      {success && <div className="dr-card dr-section dr-msg dr-msg--ok">{success}</div>}

      <div className="dr-cols">
        {/* Left card: Base medical record (Hồ sơ y tế nền) */}
        <form className="dr-card dr-section" onSubmit={handleSaveRecord}>
          <h3>Hồ sơ y tế nền</h3>

          <div className="dr-form-grid">
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-blood">Nhóm máu</label>
              <select id="mr-blood" className="dr-input" value={bloodType}
                onChange={(e) => setBloodType(e.target.value)}>
                {BLOOD_TYPES.map((bt) => (
                  <option key={bt || 'empty'} value={bt}>{bt || 'Chưa rõ'}</option>
                ))}
              </select>
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-allergies">Dị ứng đã biết</label>
              <input id="mr-allergies" className="dr-input" value={allergies}
                onChange={(e) => setAllergies(e.target.value)} placeholder="VD: Penicillin" />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-height">Chiều cao (cm)</label>
              <input id="mr-height" type="number" step="0.1" className="dr-input" value={heightCm}
                onChange={(e) => setHeightCm(e.target.value)} placeholder="156" />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="mr-weight">Cân nặng (kg)</label>
              <input id="mr-weight" type="number" step="0.1" className="dr-input" value={weightKg}
                onChange={(e) => setWeightKg(e.target.value)} placeholder="58" />
            </div>
          </div>

          <div className="dr-field">
            <label className="dr-label" htmlFor="mr-past">Các chẩn đoán trước đây</label>
            <textarea id="mr-past" className="dr-textarea" value={pastDiagnoses}
              onChange={(e) => setPastDiagnoses(e.target.value)}
              placeholder="Nhập các chẩn đoán trước đây" />
          </div>

          <button type="submit" className="dr-btn dr-btn--block" disabled={savingRecord}>
            <IconCheck size={16} /> {savingRecord ? 'Đang lưu...' : 'Lưu hồ sơ'}
          </button>
        </form>

        {/* Right card: Chronic conditions (Bệnh mạn tính) */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          <div className="dr-card dr-section">
            <div className="dr-section__head">
              <h3>Bệnh mạn tính</h3>
              <button type="button" className="dr-btn dr-btn--soft"
                onClick={() => setShowAddForm(!showAddForm)}>
                {showAddForm ? 'Đóng form' : '+ Thêm bệnh'}
              </button>
            </div>

            {showAddForm && (
              <form onSubmit={handleAddCondition} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div className="dr-form-grid">
                  <input className="dr-input" value={conditionName}
                    onChange={(e) => setConditionName(e.target.value)}
                    placeholder="Tên bệnh mạn tính *" required />
                  <input type="date" className="dr-input" value={diagnosedDate}
                    onChange={(e) => setDiagnosedDate(e.target.value)} />
                  <select className="dr-input" value={severity} onChange={(e) => setSeverity(e.target.value)}>
                    <option value="Nhẹ">Nhẹ</option>
                    <option value="Vừa">Vừa</option>
                    <option value="Nặng">Nặng</option>
                  </select>
                  <input className="dr-input" value={conditionNotes}
                    onChange={(e) => setConditionNotes(e.target.value)} placeholder="Ghi chú" />
                </div>
                <div className="dr-actions">
                  <button type="submit" className="dr-btn" disabled={savingCondition || conditionName.trim() === ''}>
                    {savingCondition ? 'Đang thêm...' : 'Lưu bệnh mạn tính'}
                  </button>
                </div>
              </form>
            )}

            <div className="dr-table-wrap">
              <table className="dr-table">
                <thead>
                  <tr>
                    <th>Bệnh mạn tính</th>
                    <th>Ngày chẩn đoán</th>
                    <th>Mức độ</th>
                    <th>Trạng thái</th>
                  </tr>
                </thead>
                <tbody>
                  {conditions.map((c) => (
                    <tr key={c.conditionId}>
                      <td>
                        <strong>{c.conditionName}</strong>
                        {c.notes && <div className="dr-foot">{c.notes}</div>}
                      </td>
                      <td>{c.diagnosedDate ?? '-'}</td>
                      <td>
                        {c.severity ? <Chip tone={severityTone(c.severity)}>{c.severity}</Chip> : '-'}
                      </td>
                      <td>
                        <button type="button" onClick={() => handleToggleStatus(c)}
                          style={{ border: 0, background: 'none', padding: 0, cursor: 'pointer' }}
                          title="Bấm để đổi trạng thái">
                          <Chip tone={c.status === 'Active' ? 'blue' : 'green'}>
                            {c.status === 'Active' ? 'Đang theo dõi' : 'Ổn định'}
                          </Chip>
                        </button>
                      </td>
                    </tr>
                  ))}
                  {conditions.length === 0 && (
                    <tr><td colSpan={4} className="dr-empty">Chưa có bệnh mạn tính nào.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {/* Compact recent appointments table */}
          <div className="dr-card dr-section">
            <h3>Lịch sử khám gần đây</h3>
            <div className="dr-table-wrap">
              <table className="dr-table">
                <thead>
                  <tr>
                    <th>Thời gian</th>
                    <th>Bác sĩ</th>
                    <th>Trạng thái</th>
                    <th>Kết luận</th>
                  </tr>
                </thead>
                <tbody>
                  {appointments.map((a) => (
                    <tr key={a.appointmentId}>
                      <td>{fmtDay(a.scheduledStart, true)}</td>
                      <td>{a.doctorName ?? '-'}</td>
                      <td><Chip tone={a.status === 'Completed' ? 'green' : 'blue'}>{a.status}</Chip></td>
                      <td>{a.conclusion ?? a.findings ?? '-'}</td>
                    </tr>
                  ))}
                  {appointments.length === 0 && (
                    <tr><td colSpan={4} className="dr-empty">Chưa có lịch sử khám.</td></tr>
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}

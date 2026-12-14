import { useEffect, useState } from 'react'
import {
  assignDoctor,
  fetchAssignableDoctors,
  type AssignableDoctor,
  type DoctorPatientRow,
} from '../api/staff/doctorReports'
import { errorMessage, useI18n } from '../i18n/context'
import { Avatar } from './StaffUi'

interface Props {
  fromDoctorName: string
  currentDoctorId: number
  patients: DoctorPatientRow[]
  onCancel: () => void
  /** Called with the number of patients moved. */
  onDone: (moved: number) => void
}

/** ST_DoiBacSi: side panel to pick the new responsible doctor for the chosen patients. */
export default function ReassignDoctorPanel({ fromDoctorName, currentDoctorId, patients, onCancel, onDone }: Props) {
  const { t } = useI18n()
  const [doctors, setDoctors] = useState<AssignableDoctor[]>([])
  const [newDoctorId, setNewDoctorId] = useState<number | null>(null)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchAssignableDoctors()
      .then((list) => setDoctors(list.filter((d) => d.doctorId !== currentDoctorId)))
      .catch((err) => setError(errorMessage(t, err)))
  }, [currentDoctorId, t])

  const confirm = async () => {
    if (newDoctorId === null) return
    setSaving(true)
    setError(null)
    try {
      const moved = await assignDoctor(patients.map((p) => p.patientId), newDoctorId)
      onDone(moved)
    } catch (err) {
      setError(errorMessage(t, err))
      setSaving(false)
    }
  }

  return (
    <aside className="st-card st-panel">
      <h3 style={{ margin: 0 }}>Đổi bác sĩ phụ trách</h3>
      <p className="st-muted" style={{ margin: 0 }}>Mỗi bệnh nhân chỉ có một bác sĩ phụ trách tại một thời điểm.</p>

      <div>
        <strong>BỆNH NHÂN ĐƯỢC CHUYỂN ({patients.length})</strong>
        <ul style={{ listStyle: 'none', padding: 0, margin: '8px 0 0' }}>
          {patients.map((p) => (
            <li key={p.patientId} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0' }}>
              <Avatar name={p.fullName} />
              <span>{p.fullName}</span>
            </li>
          ))}
        </ul>
        <div className="st-muted">Hiện do BS. {fromDoctorName} phụ trách.</div>
      </div>

      <div>
        <strong>CHỌN BÁC SĨ MỚI</strong>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 8 }}>
          {doctors.map((d) => (
            <label key={d.doctorId} className="st-check st-card" style={{ padding: 10 }}>
              <input type="radio" name="new-doctor" checked={newDoctorId === d.doctorId}
                onChange={() => setNewDoctorId(d.doctorId)} />
              <span>
                <strong>BS. {d.doctorName}</strong>
                <small className="st-muted" style={{ display: 'block' }}>
                  {d.specialty} · đang quản lý {d.managedPatients} bệnh nhân
                </small>
              </span>
            </label>
          ))}
          {doctors.length === 0 && !error && <div className="st-muted">Chưa có bác sĩ nào khác đang hoạt động.</div>}
        </div>
        <div className="st-muted" style={{ marginTop: 6 }}>Chỉ hiện bác sĩ đang hoạt động. Bác sĩ bị khóa không được chọn.</div>
      </div>

      {error && <div className="st-msg st-msg--err">{error}</div>}

      <div style={{ display: 'flex', gap: 8 }}>
        <button type="button" className="st-btn st-btn--ghost" onClick={onCancel} disabled={saving}>Hủy</button>
        <button type="button" className="st-btn" onClick={() => void confirm()}
          disabled={saving || newDoctorId === null}>
          {saving ? 'Đang chuyển...' : 'Xác nhận chuyển'}
        </button>
      </div>
    </aside>
  )
}

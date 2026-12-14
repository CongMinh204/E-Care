import { useEffect, useState } from 'react'
import {
  assignDoctor,
  fetchAssignableDoctors,
  type AssignableDoctor,
  type DoctorPatientRow,
} from '../api/staff/doctorReports'
import { Icon } from '../components/Icon'
import { errorMessage, useI18n } from '../i18n/context'
import { initials } from './staffFormat'

interface Props {
  fromDoctorName: string
  currentDoctorId: number
  patients: DoctorPatientRow[]
  onCancel: () => void
  /** Called with the number of patients moved. */
  onDone: (moved: number) => void
}

/** ST_DoiBacSi: dialog to pick the new responsible doctor for the chosen patients. */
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
    <div className="st-dialog-backdrop" role="presentation" onClick={() => !saving && onCancel()}>
      <div
        className="st-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="reassign-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="st-dialog-head">
          <div>
            <h3 id="reassign-title">Đổi bác sĩ phụ trách</h3>
            <p>Mỗi bệnh nhân chỉ có một bác sĩ phụ trách tại một thời điểm.</p>
          </div>
          <button type="button" className="st-dialog-close" aria-label="Đóng" disabled={saving} onClick={onCancel}>
            <Icon name="close" size={18} />
          </button>
        </div>

        <div>
          <div className="st-dialog-label">BỆNH NHÂN ĐƯỢC CHUYỂN ({patients.length})</div>
          <div className="st-dialog-tags">
            {patients.map((p) => (
              <span key={p.patientId} className="st-dialog-tag">{p.fullName}</span>
            ))}
          </div>
          <div className="st-dialog-note">
            Hiện do <b>BS. {fromDoctorName}</b> phụ trách.
          </div>
        </div>

        <div>
          <div className="st-dialog-label">CHỌN BÁC SĨ MỚI</div>
          <div className="st-dialog-doctors" role="radiogroup">
            {doctors.map((d) => {
              const on = newDoctorId === d.doctorId
              return (
                <button
                  key={d.doctorId}
                  type="button"
                  role="radio"
                  aria-checked={on}
                  className={on ? 'st-doctor-option on' : 'st-doctor-option'}
                  onClick={() => setNewDoctorId(d.doctorId)}
                >
                  <span className="st-doctor-avatar">{initials(d.doctorName)}</span>
                  <span className="st-doctor-text">
                    <span className="st-doctor-name">BS. {d.doctorName}</span>
                    <span className="st-doctor-sub">
                      {d.specialty} · đang quản lý {d.managedPatients} bệnh nhân
                    </span>
                  </span>
                  <span className="st-doctor-radio">{on && <Icon name="tick" size={14} />}</span>
                </button>
              )
            })}
            {doctors.length === 0 && !error && (
              <div className="st-dialog-note">Chưa có bác sĩ nào khác đang hoạt động.</div>
            )}
          </div>
          <div className="st-dialog-note">Chỉ hiện bác sĩ đang hoạt động. Bác sĩ bị khóa không được chọn.</div>
        </div>

        {error && <div className="st-msg st-msg--err">{error}</div>}

        <div className="st-dialog-actions">
          <button type="button" className="st-dialog-cancel" onClick={onCancel} disabled={saving}>Hủy</button>
          <button type="button" className="st-dialog-ok" onClick={() => void confirm()}
            disabled={saving || newDoctorId === null}>
            <Icon name="tick" size={18} />
            {saving ? 'Đang chuyển...' : 'Xác nhận chuyển'}
          </button>
        </div>
      </div>
    </div>
  )
}

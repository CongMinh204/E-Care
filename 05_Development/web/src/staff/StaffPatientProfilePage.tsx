import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fetchPatientProfile } from '../api/common/patients'
import { errorMessage, useI18n } from '../i18n/context'
import type { PatientProfile } from '../types/clinical'
import { Avatar, Chip } from './StaffUi'

function formatGender(gender: string): string {
  if (gender === 'Male') return 'Nam'
  if (gender === 'Female') return 'Nữ'
  return gender || '-'
}

function formatDob(isoDate: string): string {
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

/** Staff read-only patient profile (UC-13; no medical record or prescription access). */
export default function StaffPatientProfilePage() {
  const { id = '' } = useParams()
  const { t } = useI18n()
  const navigate = useNavigate()
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [loadedId, setLoadedId] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    fetchPatientProfile(id)
      .then(data => { if (alive) { setProfile(data); setError(null) } })
      .catch(err => { if (alive) { setProfile(null); setError(errorMessage(t, err)) } })
      .finally(() => { if (alive) setLoadedId(id) })
    return () => { alive = false }
  }, [id, t])

  const loading = loadedId !== id

  return (
    <div className="st-page">
      <div className="st-toolbar">
        <button type="button" className="st-btn st-btn--ghost" onClick={() => navigate('/staff/patients')}>
          ← Quay lại danh sách
        </button>
      </div>

      {loading && <div className="st-card st-panel st-muted">Đang tải hồ sơ bệnh nhân...</div>}
      {error && <div className="st-card st-panel st-msg st-msg--err">{error}</div>}

      {!loading && profile && (
        <div className="st-card st-panel">
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 12 }}>
            <span className="st-patient">
              <Avatar name={profile.fullName ?? profile.patientCode} />
              <span>
                <strong style={{ fontSize: 18 }}>{profile.fullName ?? 'Chưa cập nhật'}</strong>
                <small>Mã BN: {profile.patientCode}</small>
              </span>
            </span>
            <Chip tone={profile.status === 'Active' ? 'green' : 'grey'}>
              {profile.status === 'Active' ? 'Đang hoạt động' : 'Ngưng hoạt động'}
            </Chip>
          </div>

          <div className="st-table-wrap">
            <table className="st-table">
              <tbody>
                <tr><th style={{ width: 220 }}>Số điện thoại</th><td>{profile.phone ?? '-'}</td></tr>
                <tr><th>Email</th><td>{profile.email ?? '-'}</td></tr>
                <tr><th>Ngày sinh</th><td>{formatDob(profile.dateOfBirth)}</td></tr>
                <tr><th>Giới tính</th><td>{formatGender(profile.gender)}</td></tr>
                <tr><th>Địa chỉ</th><td>{profile.address ?? '-'}</td></tr>
                <tr><th>Liên hệ khẩn cấp</th><td>{profile.emergencyContact ?? '-'}</td></tr>
                <tr><th>Bác sĩ phụ trách</th><td>{profile.responsibleDoctorName ?? 'Chưa phân công'}</td></tr>
                <tr><th>Tiền sử cơ bản</th><td>{profile.healthBackground ?? '-'}</td></tr>
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  )
}

import { useEffect, useState } from 'react'
import { fetchPatientProfile } from '../api/common/patients'
import { errorMessage, useI18n } from '../i18n/context'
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

/** Doctor patient overview tab (UC-13), 2-column layout matching prototype. */
export default function PatientOverviewTab({ patientId, onTabChange }: Props) {
  const { t } = useI18n()
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    fetchPatientProfile(patientId)
      .then((data) => {
        setProfile(data)
        setError('')
      })
      .catch((err) => {
        setError(errorMessage(t, err))
      })
  }, [patientId, t])

  if (error) {
    return <div className="dr-card dr-section dr-msg dr-msg--err">{error}</div>
  }

  if (!profile) {
    return <div className="dr-card dr-section">Đang tải hồ sơ bệnh nhân...</div>
  }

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

      {/* Right column: Quick shortcuts to M4 & M2 tabs */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
        <div className="dr-card dr-section">
          <div className="dr-section__head">
            <h3>Chỉ số sinh tồn mới nhất</h3>
            <button type="button" className="dr-btn dr-btn--soft" onClick={() => onTabChange('vitals')}>
              Xem biểu đồ
            </button>
          </div>
          <p className="dr-detail__meta">
            Mở tab Chỉ số sinh tồn để xem nhịp tim, SpO2, huyết áp và nhiệt độ mới nhất từ đồng hồ.
          </p>
        </div>

        <div className="dr-card dr-section">
          <div className="dr-section__head">
            <h3>Truy cập nhanh hồ sơ điều trị</h3>
          </div>
          <div className="dr-actions">
            <button type="button" className="dr-btn dr-btn--soft" onClick={() => onTabChange('record')}>
              Hồ sơ y tế & bệnh mạn tính
            </button>
            <button type="button" className="dr-btn dr-btn--soft" onClick={() => onTabChange('plan')}>
              Kế hoạch chăm sóc
            </button>
            <button type="button" className="dr-btn dr-btn--soft" onClick={() => onTabChange('rx')}>
              Đơn thuốc & tuân thủ
            </button>
          </div>
        </div>
      </div>
    </div>
  )
}

import { errorMessage, useI18n } from '../i18n/context'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { doctorApi, type DoctorPatient } from '../api/doctor/doctorApi'
import { Avatar, Chip } from './DoctorUi'
import '../css/doctor.css'

/** Doctor home: patients under the doctor's care (DR_DanhSachBenhNhan, UC-12). */
export function PatientListPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [patients, setPatients] = useState<DoctorPatient[]>([])
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    doctorApi.listPatients().then(setPatients).catch(e =>
      setError(errorMessage(t, e)))
  }, [])

  return (
    <div className="dr-page">
      <div className="dr-card dr-section">
        <div className="dr-table-wrap">
          <table className="dr-table">
            <thead>
              <tr><th>Bệnh nhân</th><th>Mã</th><th>Giới tính</th><th>Tuổi</th><th>Cảnh báo</th><th /></tr>
            </thead>
            <tbody>
              {patients.map(p => (
                <tr key={p.id}>
                  <td style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <Avatar name={p.name} /> {p.name}
                  </td>
                  <td>{p.code}</td>
                  <td>{p.gender}</td>
                  <td>{p.age ?? '-'}</td>
                  <td>
                    {p.openAlerts > 0
                      ? <Chip tone="red">{p.openAlerts} đang mở</Chip>
                      : <Chip tone="green">Ổn định</Chip>}
                  </td>
                  <td>
                    <button type="button" className="dr-btn"
                      onClick={() => navigate(`/doctor/patients/${p.id}`)}>
                      Xem hồ sơ
                    </button>
                  </td>
                </tr>
              ))}
              {patients.length === 0 && !error && (
                <tr><td colSpan={6} className="dr-empty">Chưa có bệnh nhân.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
      {error && <div className="dr-msg dr-msg--err">{error}</div>}
    </div>
  )
}
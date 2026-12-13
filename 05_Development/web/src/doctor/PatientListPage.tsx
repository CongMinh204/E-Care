import { errorMessage, useI18n } from '../i18n/context'
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { doctorApi, type DoctorPatient } from '../api/doctor/doctorApi'
import { Avatar, Chip } from './DoctorUi'
import '../css/doctor.css'

const PAGE_SIZE = 20

/** Doctor home: patients under the doctor's care (DR_DanhSachBenhNhan, UC-12). */
export function PatientListPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [patients, setPatients] = useState<DoctorPatient[]>([])
  const [page, setPage] = useState(1)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    doctorApi.listPatients()
      .then(data => { if (alive) { setPatients(data); setPage(1) } })
      .catch(e => { if (alive) setError(errorMessage(t, e)) })
    return () => { alive = false }
  }, [t])

  const totalPages = Math.max(1, Math.ceil(patients.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const visiblePatients = patients.slice(startIndex, startIndex + PAGE_SIZE)
  const from = patients.length === 0 ? 0 : startIndex + 1
  const to = Math.min(startIndex + PAGE_SIZE, patients.length)

  return (
    <div className="dr-page">
      <div className="dr-card dr-table-card">
        <div className="dr-table-wrap">
          <table className="dr-table">
            <thead>
              <tr>
                <th>Bệnh nhân</th>
                <th>Mã</th>
                <th>Giới tính</th>
                <th>Tuổi</th>
                <th>Cảnh báo</th>
                <th className="dr-table__right">Thao tác</th>
              </tr>
            </thead>
            <tbody>
              {visiblePatients.map(p => (
                <tr key={p.id} className="dr-table__row-click"
                  onClick={() => navigate(`/doctor/patients/${p.id}`)}>
                  <td>
                    <span className="dr-table__patient">
                      <Avatar name={p.name} /> {p.name}
                    </span>
                  </td>
                  <td>{p.code}</td>
                  <td>{p.gender}</td>
                  <td>{p.age ?? '-'}</td>
                  <td>
                    {p.openAlerts > 0
                      ? <Chip tone="red">{p.openAlerts} đang mở</Chip>
                      : <Chip tone="green">Ổn định</Chip>}
                  </td>
                  <td className="dr-table__right">
                    <button type="button" className="dr-btn"
                      onClick={e => { e.stopPropagation(); navigate(`/doctor/patients/${p.id}`) }}>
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

        {patients.length > 0 && (
          <div className="dr-pagination">
            <span>
              Hiển thị <strong>{from}–{to}</strong> / <strong>{patients.length}</strong> bệnh nhân
            </span>
            <div className="dr-pagination__pages">
              <button type="button" className="dr-pg" disabled={currentPage <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}>
                Trước
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                <button key={n} type="button"
                  className={`dr-pg${n === currentPage ? ' dr-pg--on' : ''}`}
                  onClick={() => setPage(n)}>
                  {n}
                </button>
              ))}
              <button type="button" className="dr-pg" disabled={currentPage >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
                Sau
              </button>
            </div>
          </div>
        )}
      </div>
      {error && <div className="dr-msg dr-msg--err">{error}</div>}
    </div>
  )
}
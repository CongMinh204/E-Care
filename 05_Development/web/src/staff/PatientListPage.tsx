import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { staffApi, type StaffPatient } from '../api/staff/staffApi'
import { errorMessage, useI18n } from '../i18n/context'
import { Chip, PatientCell } from './StaffUi'

export default function PatientListPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [list, setList] = useState<StaffPatient[]>([])
  const [keyword, setKeyword] = useState('')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    staffApi
      .listPatients()
      .then((d) => {
        if (alive) setList(d)
      })
      .catch((e) => {
        if (alive) setError(errorMessage(t, e))
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [t])

  const shown = useMemo(() => {
    const q = keyword.trim().toLowerCase()
    if (!q) return list
    return list.filter(
      (p) =>
        p.name.toLowerCase().includes(q) ||
        p.code.toLowerCase().includes(q) ||
        p.doctor.toLowerCase().includes(q),
    )
  }, [list, keyword])

  return (
    <div className="st-page">
      <div className="st-filters" style={{ justifyContent: 'space-between', alignItems: 'center' }}>
        <input
          type="search"
          className="st-input"
          style={{ maxWidth: 320 }}
          value={keyword}
          onChange={(e) => setKeyword(e.target.value)}
          placeholder="Tìm theo tên, mã BN hoặc bác sĩ..."
        />
        <span style={{ fontSize: 13, color: '#64748b' }}>{shown.length} bệnh nhân</span>
      </div>

      <div className="st-card st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>Bệnh nhân</th>
              <th>Giới tính / Tuổi</th>
              <th>Bác sĩ phụ trách</th>
              <th>Cảnh báo mở</th>
              <th style={{ textAlign: 'right' }}>Thao tác</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((p) => (
              <tr
                key={p.id}
                style={{ cursor: 'pointer' }}
                onClick={() => navigate(`/staff/patients/${encodeURIComponent(p.id)}`)}
              >
                <td>
                  <PatientCell patient={p} />
                </td>
                <td>
                  {p.gender}
                  {p.age !== null ? ` · ${p.age} tuổi` : ''}
                </td>
                <td>{p.doctor || '--'}</td>
                <td>
                  {p.openAlerts > 0 ? (
                    <Chip tone="red">{p.openAlerts} đang mở</Chip>
                  ) : (
                    <Chip tone="green">Ổn định</Chip>
                  )}
                </td>
                <td style={{ textAlign: 'right' }} onClick={(e) => e.stopPropagation()}>
                  <button
                    type="button"
                    className="st-btn"
                    onClick={() => navigate(`/staff/patients/${encodeURIComponent(p.id)}`)}
                  >
                    Chi tiết
                  </button>
                </td>
              </tr>
            ))}
            {!loading && shown.length === 0 && (
              <tr>
                <td colSpan={5} className="st-empty">
                  Không có bệnh nhân nào.
                </td>
              </tr>
            )}
            {loading && (
              <tr>
                <td colSpan={5} className="st-empty">
                  Đang tải...
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>

      {error && <div className="st-msg st-msg--err">{error}</div>}
    </div>
  )
}
import { useEffect, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchPatients } from '../api/common/patients'
import { errorMessage, useI18n } from '../i18n/context'
import type { PatientSummary } from '../types/clinical'
import { Avatar, Chip, IconCheck, IconDoc, IconSearch, StatCard } from './StaffUi'

type StatusFilter = '' | 'Active' | 'Inactive'
const PAGE_SIZE = 10

function formatGender(gender: string): string {
  if (gender === 'Male') return 'Nam'
  if (gender === 'Female') return 'Nữ'
  return gender || '-'
}

function formatDob(isoDate: string): string {
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

/** Staff patient list (ST_DanhSachBenhNhan, UC-12). */
export default function StaffPatientListPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const [patients, setPatients] = useState<PatientSummary[]>([])
  const [search, setSearch] = useState('')
  const [status, setStatus] = useState<StatusFilter>('')
  const [page, setPage] = useState(1)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    let alive = true
    const timer = setTimeout(() => {
      setLoading(true)
      setError(null)
      fetchPatients(search, status)
        .then(data => { if (alive) { setPatients(data); setPage(1) } })
        .catch(err => { if (alive) setError(errorMessage(t, err)) })
        .finally(() => { if (alive) setLoading(false) })
    }, 200)
    return () => { alive = false; clearTimeout(timer) }
  }, [search, status, t])

  const activeCount = patients.filter(p => p.status === 'Active').length
  const inactiveCount = patients.filter(p => p.status !== 'Active').length
  const totalPages = Math.max(1, Math.ceil(patients.length / PAGE_SIZE))
  const currentPage = Math.min(page, totalPages)
  const startIndex = (currentPage - 1) * PAGE_SIZE
  const visiblePatients = patients.slice(startIndex, startIndex + PAGE_SIZE)
  const from = patients.length === 0 ? 0 : startIndex + 1
  const to = Math.min(startIndex + PAGE_SIZE, patients.length)

  return (
    <div className="st-page">
      <div className="st-stats">
        <StatCard tone="blue" icon={<IconDoc />} label="Tổng bệnh nhân" value={patients.length} />
        <StatCard tone="green" icon={<IconCheck />} label="Đang hoạt động" value={activeCount} />
        <StatCard tone="red" icon={<IconDoc />} label="Ngưng hoạt động" value={inactiveCount} />
      </div>

      <div className="st-toolbar">
        <div className="st-search">
          <IconSearch size={16} />
          <input
            type="search"
            value={search}
            onChange={e => setSearch(e.target.value)}
            placeholder="Tìm theo tên, mã BN, số điện thoại..."
          />
        </div>
        <div className="st-filters">
          <button type="button" className={`st-pill${status === '' ? ' st-pill--on' : ''}`}
            onClick={() => setStatus('')}>Tất cả</button>
          <button type="button" className={`st-pill${status === 'Active' ? ' st-pill--on' : ''}`}
            onClick={() => setStatus('Active')}>Đang hoạt động</button>
          <button type="button" className={`st-pill${status === 'Inactive' ? ' st-pill--on' : ''}`}
            onClick={() => setStatus('Inactive')}>Ngưng hoạt động</button>
        </div>
      </div>

      {error && <div className="st-msg st-msg--err">{error}</div>}

      <div className="st-card st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>Bệnh nhân</th>
              <th>Số điện thoại</th>
              <th>Ngày sinh</th>
              <th>Giới tính</th>
              <th>Trạng thái</th>
              <th />
            </tr>
          </thead>
          <tbody>
            {loading && (
              <tr><td colSpan={6} className="st-empty">Đang tải danh sách bệnh nhân...</td></tr>
            )}
            {!loading && visiblePatients.map(p => (
              <tr key={p.patientId} className="st-row-click"
                onClick={() => navigate(`/staff/patients/${p.patientId}`)}>
                <td>
                  <span className="st-patient">
                    <Avatar name={p.fullName ?? p.patientCode} />
                    <span>
                      <strong>{p.fullName ?? 'Chưa cập nhật'}</strong>
                      <small>{p.patientCode}</small>
                    </span>
                  </span>
                </td>
                <td>{p.phone ?? '-'}</td>
                <td>{formatDob(p.dateOfBirth)}</td>
                <td>{formatGender(p.gender)}</td>
                <td>
                  <Chip tone={p.status === 'Active' ? 'green' : 'grey'}>
                    {p.status === 'Active' ? 'Hoạt động' : 'Ngưng'}
                  </Chip>
                </td>
                <td>
                  <button type="button" className="st-link"
                    onClick={e => { e.stopPropagation(); navigate(`/staff/patients/${p.patientId}`) }}>
                    Xem hồ sơ
                  </button>
                </td>
              </tr>
            ))}
            {!loading && patients.length === 0 && !error && (
              <tr><td colSpan={6} className="st-empty">Không tìm thấy bệnh nhân nào.</td></tr>
            )}
          </tbody>
        </table>
        {!loading && patients.length > 0 && (
          <div className="st-pagination">
            <span>
              Hiển thị <strong>{from}–{to}</strong> / <strong>{patients.length}</strong> bệnh nhân
            </span>
            <div className="st-pagination__pages">
              <button type="button" className="st-pg" disabled={currentPage <= 1}
                onClick={() => setPage(p => Math.max(1, p - 1))}>
                Trước
              </button>
              {Array.from({ length: totalPages }, (_, i) => i + 1).map(n => (
                <button key={n} type="button"
                  className={`st-pg${n === currentPage ? ' st-pg--on' : ''}`}
                  onClick={() => setPage(n)}>
                  {n}
                </button>
              ))}
              <button type="button" className="st-pg" disabled={currentPage >= totalPages}
                onClick={() => setPage(p => Math.min(totalPages, p + 1))}>
                Sau
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

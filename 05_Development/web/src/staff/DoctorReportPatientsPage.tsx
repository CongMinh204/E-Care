import { useCallback, useEffect, useState } from 'react'
import { useOutletContext, useParams } from 'react-router-dom'
import {
  fetchDoctorPatients,
  type DoctorPatientRow,
  type DoctorPatientsResponse,
} from '../api/staff/doctorReports'
import type { HeaderContext } from '../app/layouts/WebLayout'
import { errorMessage, useI18n } from '../i18n/context'
import ReassignDoctorPanel from './ReassignDoctorPanel'
import { Avatar, Chip, IconSearch } from './StaffUi'

const pad2 = (n: number) => String(n).padStart(2, '0')

function showDay(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()}`
}

function ageOf(isoDate: string): number {
  const born = new Date(isoDate)
  const now = new Date()
  let age = now.getFullYear() - born.getFullYear()
  if (now < new Date(now.getFullYear(), born.getMonth(), born.getDate())) age -= 1
  return age
}

function formatGender(gender: string): string {
  if (gender === 'Male') return 'Nam'
  if (gender === 'Female') return 'Nữ'
  return gender || '-'
}

/** ST_BaoCaoBacSiChiTiet + ST_DoiBacSi: patients of one doctor, and moving some of them to another doctor. */
export default function DoctorReportPatientsPage() {
  const { t } = useI18n()
  const { doctorId } = useParams()
  const id = Number(doctorId)
  const { setHeaderTitle } = useOutletContext<HeaderContext>()

  const [data, setData] = useState<DoctorPatientsResponse | null>(null)
  const [keyword, setKeyword] = useState('')
  const [selected, setSelected] = useState<number[]>([])
  const [panelOpen, setPanelOpen] = useState(false)
  const [notice, setNotice] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = useCallback(async (search: string) => {
    setLoading(true)
    setError(null)
    try {
      setData(await fetchDoctorPatients(id, search))
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setLoading(false)
    }
  }, [id, t])

  // Search after the user stops typing for a moment.
  useEffect(() => {
    const timer = setTimeout(() => { void load(keyword) }, 300)
    return () => clearTimeout(timer)
  }, [keyword, load])

  // The header says whose patients these are.
  const doctorName = data?.doctor.doctorName
  useEffect(() => {
    if (doctorName) setHeaderTitle(`Bệnh nhân của BS. ${doctorName}`)
  }, [doctorName, setHeaderTitle])

  const toggle = (patientId: number) =>
    setSelected((cur) => (cur.includes(patientId) ? cur.filter((x) => x !== patientId) : [...cur, patientId]))

  const rows = data?.patients ?? []
  const allOn = rows.length > 0 && rows.every((r) => selected.includes(r.patientId))
  const toggleAll = () => setSelected(allOn ? [] : rows.map((r) => r.patientId))
  const chosen: DoctorPatientRow[] = rows.filter((r) => selected.includes(r.patientId))

  const moved = (count: number) => {
    setPanelOpen(false)
    setSelected([])
    setNotice(`Đã chuyển ${count} bệnh nhân sang bác sĩ mới.`)
    void load(keyword)
  }

  const stat = (label: string, value: number, note: string) => (
    <div className="st-card" style={{ padding: 16 }}>
      <div className="st-muted" style={{ fontWeight: 600 }}>{label}</div>
      <div style={{ fontSize: 28, fontWeight: 800, color: '#1d4ed8' }}>{value}</div>
      <div className="st-muted" style={{ fontSize: 12 }}>{note}</div>
    </div>
  )

  return (
    <div className="st-page">
      {error && <div className="st-msg st-msg--err">{error}</div>}
      {notice && <div className="st-msg st-msg--ok">{notice}</div>}

      {data && (
        <>
          <div className="st-card" style={{ padding: 16, display: 'flex', alignItems: 'center', gap: 12 }}>
            <Avatar name={data.doctor.doctorName} />
            <div style={{ flex: 1 }}>
              <strong>BS. {data.doctor.doctorName}</strong>
              <div className="st-muted">{data.doctor.specialty} · Phòng {data.doctor.room}</div>
            </div>
            <Chip tone={data.doctor.active ? 'green' : 'grey'}>
              {data.doctor.active ? 'Đang hoạt động' : 'Đã khóa'}
            </Chip>
          </div>

          <div className="st-stats">
            {stat('Đang quản lý', data.managedPatients, 'bệnh nhân')}
            {stat('Đang theo dõi', data.followedPatients, 'đã kích hoạt hồ sơ')}
            {stat('Chưa kích hoạt', data.inactivePatients, 'chờ khám đầu tiên')}
            {stat('Có lịch khám sắp tới', data.upcomingPatients, 'trong 14 ngày')}
          </div>

          <p className="st-muted" style={{ margin: 0 }}>
            Số liệu tại thời điểm hiện tại, không phụ thuộc ngày lọc. Chọn bệnh nhân rồi bấm nút xanh để đổi bác sĩ
            phụ trách.
          </p>

          <div>
            <div className="st-card st-table-wrap">
              <div className="st-toolbar" style={{ padding: 14 }}>
                <label className="st-search" style={{ flex: 1 }}>
                  <IconSearch />
                  <input placeholder="Tìm theo tên hoặc số điện thoại" value={keyword}
                    onChange={(e) => setKeyword(e.target.value)} />
                </label>
                <button type="button" className="st-btn" disabled={selected.length === 0}
                  onClick={() => { setNotice(null); setPanelOpen(true) }}>
                  Đổi bác sĩ phụ trách ({selected.length})
                </button>
              </div>
              <table className="st-table">
                <thead>
                  <tr>
                    <th><input type="checkbox" checked={allOn} onChange={toggleAll} aria-label="Chọn tất cả" /></th>
                    <th>Bệnh nhân</th>
                    <th>Số điện thoại</th>
                    <th>Hồ sơ</th>
                    <th>Khám gần nhất</th>
                    <th>Lịch khám tiếp theo</th>
                  </tr>
                </thead>
                <tbody>
                  {!loading && rows.map((p) => (
                    <tr key={p.patientId}>
                      <td>
                        <input type="checkbox" checked={selected.includes(p.patientId)}
                          onChange={() => toggle(p.patientId)} aria-label={`Chọn ${p.fullName}`} />
                      </td>
                      <td>
                        <span className="st-patient">
                          <Avatar name={p.fullName} />
                          <span>
                            <strong>{p.fullName}</strong>
                            <small>{formatGender(p.gender)} · {ageOf(p.dateOfBirth)} tuổi</small>
                          </span>
                        </span>
                      </td>
                      <td>{p.phone}</td>
                      <td>
                        <Chip tone={p.status === 'Active' ? 'green' : 'amber'}>
                          {p.status === 'Active' ? 'Đang theo dõi' : 'Chưa kích hoạt'}
                        </Chip>
                      </td>
                      <td>{p.lastVisit ? showDay(p.lastVisit) : 'Chưa có'}</td>
                      <td>{showDay(p.nextVisit)}</td>
                    </tr>
                  ))}
                  {!loading && rows.length === 0 && (
                    <tr><td colSpan={6} className="st-empty">Không có bệnh nhân nào.</td></tr>
                  )}
                </tbody>
              </table>
              <div className="st-muted" style={{ padding: 12 }}>
                Hiển thị {rows.length} / {data.managedPatients} bệnh nhân · đã chọn {selected.length}
              </div>
            </div>

            {panelOpen && (
              <ReassignDoctorPanel
                fromDoctorName={data.doctor.doctorName}
                currentDoctorId={data.doctor.doctorId}
                patients={chosen}
                onCancel={() => setPanelOpen(false)}
                onDone={moved}
              />
            )}
          </div>
        </>
      )}
    </div>
  )
}

import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchDoctorReport, type DoctorReportResponse } from '../api/staff/doctorReports'
import { errorMessage, useI18n } from '../i18n/context'
import { Avatar, Chip } from './StaffUi'

const pad2 = (n: number) => String(n).padStart(2, '0')
const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const showDate = (iso: string) => iso.split('-').reverse().join('/')

/** ST_BaoCaoBacSi: how many patients each doctor manages and has examined in a period. */
export default function DoctorReportPage() {
  const { t } = useI18n()
  const navigate = useNavigate()
  const defaultTo = useMemo(() => toIsoDate(new Date()), [])
  const defaultFrom = useMemo(() => {
    const d = new Date()
    d.setDate(d.getDate() - 29)
    return toIsoDate(d)
  }, [])

  const [doctorId, setDoctorId] = useState<number | null>(null)
  const [fromDate, setFromDate] = useState(defaultFrom)
  const [toDate, setToDate] = useState(defaultTo)
  const [report, setReport] = useState<DoctorReportResponse | null>(null)
  // The doctor drop-down always lists every doctor, even when the table shows only one.
  const [allDoctors, setAllDoctors] = useState<DoctorReportResponse['doctors']>([])
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const load = async (id: number | null, from: string, to: string) => {
    if (from > to) {
      setError('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
      return
    }
    setLoading(true)
    setError(null)
    try {
      const data = await fetchDoctorReport(id, from, to)
      setReport(data)
      if (id === null) setAllDoctors(data.doctors)
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load(null, defaultFrom, defaultTo)
  }, [])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    void load(doctorId, fromDate, toDate)
  }

  const reset = () => {
    setDoctorId(null)
    setFromDate(defaultFrom)
    setToDate(defaultTo)
    void load(null, defaultFrom, defaultTo)
  }

  const openDoctor = (id: number) => navigate(`/staff/doctor-reports/${id}`)

  return (
    <div className="st-page">
      <form className="st-card" onSubmit={submit}
        style={{ padding: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
        <div className="st-field" style={{ minWidth: 220 }}>
          <label htmlFor="dr-doctor">Bác sĩ</label>
          <select id="dr-doctor" className="st-input" value={doctorId ?? ''}
            onChange={(e) => setDoctorId(e.target.value ? Number(e.target.value) : null)}>
            <option value="">Tất cả bác sĩ</option>
            {allDoctors.map((d) => (
              <option key={d.doctorId} value={d.doctorId}>BS. {d.doctorName}</option>
            ))}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="dr-from">Từ ngày</label>
          <input id="dr-from" type="date" className="st-input" value={fromDate}
            onChange={(e) => setFromDate(e.target.value)} />
        </div>
        <div className="st-field">
          <label htmlFor="dr-to">Đến ngày</label>
          <input id="dr-to" type="date" className="st-input" value={toDate}
            onChange={(e) => setToDate(e.target.value)} />
        </div>
        <button type="submit" className="st-btn" disabled={loading}>
          {loading ? 'Đang tải...' : 'Xem báo cáo'}
        </button>
        <button type="button" className="st-btn st-btn--ghost" onClick={reset}>Đặt lại 30 ngày gần nhất</button>
      </form>

      {error && <div className="st-msg st-msg--err">{error}</div>}

      {report && (
        <p className="st-muted" style={{ margin: 0 }}>
          Cột <strong>Đang quản lý</strong> là số bệnh nhân bác sĩ phụ trách ở thời điểm hiện tại, không đổi theo
          ngày lọc. Bấm tên bác sĩ hoặc số này để xem danh sách bệnh nhân. Các cột còn lại tính trong khoảng{' '}
          {showDate(report.fromDate)} - {showDate(report.toDate)}.
        </p>
      )}

      <div className="st-card st-table-wrap">
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: 0 }}>Hoạt động của bác sĩ</h3>
          {report && <div className="st-muted">{report.doctors.length} bác sĩ</div>}
        </div>
        <table className="st-table">
          <thead>
            <tr>
              <th>Bác sĩ</th>
              <th>Đang quản lý</th>
              <th>Buổi khám hoàn tất</th>
              <th>Bệnh nhân đã khám</th>
              <th>Hủy / Không đến</th>
            </tr>
          </thead>
          <tbody>
            {!loading && report?.doctors.map((d) => (
              <tr key={d.doctorId}>
                <td>
                  <span className="st-patient">
                    <Avatar name={d.doctorName} />
                    <span>
                      <button type="button" className="st-link" onClick={() => openDoctor(d.doctorId)}>
                        BS. {d.doctorName}
                      </button>
                      <small>{d.specialty}</small>
                    </span>
                    {!d.active && <Chip tone="grey">Đã khóa</Chip>}
                  </span>
                </td>
                <td>
                  <button type="button" className="st-link" onClick={() => openDoctor(d.doctorId)}>
                    {d.managedPatients}
                  </button>
                </td>
                <td>{d.completedVisits}</td>
                <td>{d.examinedPatients}</td>
                <td>
                  {d.cancelledVisits + d.noShowVisits}
                  <small className="st-muted" style={{ display: 'block' }}>
                    {d.cancelledVisits} hủy · {d.noShowVisits} không đến
                  </small>
                </td>
              </tr>
            ))}
            {!loading && report && report.doctors.length === 0 && (
              <tr><td colSpan={5} className="st-empty">Chưa có bác sĩ nào.</td></tr>
            )}
            {!loading && report && report.doctors.length > 0 && (
              <tr style={{ fontWeight: 700, background: '#f3f6fb' }}>
                <td>Tổng cộng</td>
                <td>{report.totals.managedPatients}</td>
                <td>{report.totals.completedVisits}</td>
                <td>
                  {report.totals.examinedPatients}
                  <small className="st-muted" style={{ display: 'block' }}>mỗi người tính một lần</small>
                </td>
                <td>{report.totals.cancelledVisits} hủy · {report.totals.noShowVisits} không đến</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

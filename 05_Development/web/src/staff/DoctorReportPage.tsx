import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { fetchDoctorReport, type DoctorReportResponse } from '../api/staff/doctorReports'
import { errorMessage, useI18n } from '../i18n/context'
import { Icon } from '../components/Icon'
import { Chip } from './StaffUi'
import { initials } from './staffFormat'

const pad2 = (n: number) => String(n).padStart(2, '0')
const toIsoDate = (d: Date) => `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
const showDate = (iso: string) => iso.split('-').reverse().join('/')
const daysBetween = (from: string, to: string) =>
  Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86_400_000) + 1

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

  const period = report
    ? report.toDate === defaultTo
      ? `${daysBetween(report.fromDate, report.toDate)} ngày gần nhất`
      : `${showDate(report.fromDate)} - ${showDate(report.toDate)}`
    : ''

  return (
    <div className="rpt-page">
      <form className="rpt-filters" onSubmit={submit}>
        <div className="rpt-field rpt-field--doctor">
          <label htmlFor="rpt-doctor">Bác sĩ</label>
          <div className="rpt-input-box">
            <span className="rpt-input-icon"><Icon name="user" size={20} /></span>
            <select id="rpt-doctor" value={doctorId ?? ''}
              onChange={(e) => setDoctorId(e.target.value ? Number(e.target.value) : null)}>
              <option value="">Tất cả bác sĩ</option>
              {allDoctors.map((d) => (
                <option key={d.doctorId} value={d.doctorId}>BS. {d.doctorName}</option>
              ))}
            </select>
          </div>
        </div>
        <div className="rpt-field rpt-field--date">
          <label htmlFor="rpt-from">Từ ngày</label>
          <div className="rpt-input-box">
            <span className="rpt-input-icon"><Icon name="calendar" size={20} /></span>
            <input id="rpt-from" type="date" value={fromDate} onChange={(e) => setFromDate(e.target.value)} />
          </div>
        </div>
        <div className="rpt-field rpt-field--date">
          <label htmlFor="rpt-to">Đến ngày</label>
          <div className="rpt-input-box">
            <span className="rpt-input-icon"><Icon name="calendar" size={20} /></span>
            <input id="rpt-to" type="date" value={toDate} onChange={(e) => setToDate(e.target.value)} />
          </div>
        </div>
        <button type="submit" className="rpt-submit" disabled={loading}>
          {loading ? 'Đang tải...' : 'Xem báo cáo'}
        </button>
        <button type="button" className="rpt-reset" onClick={reset}>Đặt lại 30 ngày gần nhất</button>
      </form>

      {error && <div className="st-msg st-msg--err">{error}</div>}

      {report && (
        <div className="rpt-info">
          <span className="rpt-info-icon"><Icon name="info" size={20} /></span>
          <div>
            Cột <b>Đang quản lý</b> là số bệnh nhân bác sĩ phụ trách ở thời điểm hiện tại, không đổi theo ngày lọc.
            Bấm tên bác sĩ hoặc số này để xem danh sách bệnh nhân. Các cột còn lại tính trong khoảng{' '}
            <b>{showDate(report.fromDate)} - {showDate(report.toDate)}</b>.
          </div>
        </div>
      )}

      <div className="rpt-card">
        <div className="rpt-card-head">
          <div className="rpt-card-title">Hoạt động của bác sĩ</div>
          {report && <div className="rpt-card-sub">{report.doctors.length} bác sĩ · {period}</div>}
        </div>
        <div className="rpt-table-box">
          <table className="rpt-table">
            <thead>
              <tr>
                <th>Bác sĩ</th>
                <th>
                  <span className="rpt-th-hint">
                    Đang quản lý
                    <span title="Số bệnh nhân bác sĩ đang phụ trách hiện tại. Không đổi theo ngày lọc.">
                      <Icon name="info" size={16} />
                    </span>
                  </span>
                </th>
                <th>Buổi khám hoàn tất</th>
                <th>
                  <span className="rpt-th-hint">
                    Bệnh nhân đã khám
                    <span title="Số bệnh nhân khác nhau đã được khám. Một người khám nhiều lần chỉ tính một.">
                      <Icon name="info" size={16} />
                    </span>
                  </span>
                </th>
                <th>Hủy / Không đến</th>
              </tr>
            </thead>
            <tbody>
              {!loading && report?.doctors.map((d) => (
                <tr key={d.doctorId} className={d.active ? undefined : 'rpt-locked'}>
                  <td>
                    <div className="rpt-doctor">
                      <span className="rpt-avatar">{initials(d.doctorName)}</span>
                      <div>
                        <div className="rpt-doctor-name">
                          <button type="button" className="rpt-link" onClick={() => openDoctor(d.doctorId)}>
                            BS. {d.doctorName}
                          </button>
                          {!d.active && <Chip tone="grey">Đã khóa</Chip>}
                        </div>
                        <div className="rpt-doctor-sub">{d.specialty}</div>
                      </div>
                    </div>
                  </td>
                  <td className="rpt-num">
                    <button type="button" className="rpt-link rpt-link--count" onClick={() => openDoctor(d.doctorId)}>
                      {d.managedPatients}
                    </button>
                  </td>
                  <td className="rpt-num">{d.completedVisits}</td>
                  <td className="rpt-num">{d.examinedPatients}</td>
                  <td className="rpt-end">
                    <span className="rpt-cancel">{d.cancelledVisits}</span> hủy
                    <span className="rpt-dot">·</span>
                    <span className="rpt-noshow">{d.noShowVisits}</span> không đến
                  </td>
                </tr>
              ))}
              {!loading && report && report.doctors.length === 0 && (
                <tr><td colSpan={5} className="st-empty">Chưa có bác sĩ nào.</td></tr>
              )}
              {!loading && report && report.doctors.length > 0 && (
                <tr className="rpt-total">
                  <td>Tổng cộng</td>
                  <td className="rpt-num">{report.totals.managedPatients}</td>
                  <td className="rpt-num">{report.totals.completedVisits}</td>
                  <td className="rpt-num">
                    {report.totals.examinedPatients}
                    <small>mỗi người tính một lần</small>
                  </td>
                  <td className="rpt-end">{report.totals.cancelledVisits} hủy · {report.totals.noShowVisits} không đến</td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

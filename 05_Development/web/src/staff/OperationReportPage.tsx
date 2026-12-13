import { useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { fetchOperationReport, type OperationReportResponse } from '../api/staff/reports'
import { errorMessage, useI18n } from '../i18n/context'

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function toIsoDate(d: Date): string {
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/** ST_BaoCao — Staff service report (UC-49): caregiver services by status, type and caregiver. Pure CSS bar chart. */
export default function OperationReportPage() {
  const { t } = useI18n()
  const today = useMemo(() => new Date(), [])
  const defaultFrom = useMemo(() => {
    const d = new Date(today)
    d.setDate(d.getDate() - 29)
    return toIsoDate(d)
  }, [today])
  const defaultTo = useMemo(() => toIsoDate(today), [today])

  const [fromDate, setFromDate] = useState(defaultFrom)
  const [toDate, setToDate] = useState(defaultTo)
  const [report, setReport] = useState<OperationReportResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  const load = async (from: string, to: string) => {
    if (from > to) {
      setErrMsg('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
      return
    }
    setLoading(true)
    setErrMsg(null)
    try {
      const data = await fetchOperationReport(from, to)
      setReport(data)
    } catch (err) {
      setErrMsg(errorMessage(t, err))
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    void load(defaultFrom, defaultTo)
  }, [])

  const handleSubmit = (e: FormEvent) => {
    e.preventDefault()
    void load(fromDate, toDate)
  }

  const maxTaskCount = useMemo(() => {
    const counts = report?.tasksByType.map((item) => item.count) ?? []
    return Math.max(1, ...counts)
  }, [report])

  return (
    <div className="st-page">
      {/* Filter bar (no Export button per spec) */}
      <form
        className="st-card"
        onSubmit={handleSubmit}
        style={{
          padding: 16,
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'flex-end',
          gap: 12,
        }}
      >
        <div className="st-field" style={{ minWidth: 180 }}>
          <label htmlFor="rep-from">Từ ngày</label>
          <input
            id="rep-from"
            type="date"
            className="st-input"
            value={fromDate}
            onChange={(e) => setFromDate(e.target.value)}
          />
        </div>
        <div className="st-field" style={{ minWidth: 180 }}>
          <label htmlFor="rep-to">Đến ngày</label>
          <input
            id="rep-to"
            type="date"
            className="st-input"
            value={toDate}
            onChange={(e) => setToDate(e.target.value)}
          />
        </div>
        <button type="submit" className="st-btn" disabled={loading}>
          {loading ? 'Đang tải...' : 'Xem báo cáo'}
        </button>
      </form>

      {errMsg && <div className="st-msg st-msg--err">{errMsg}</div>}

      {/* 4 KPI cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
          gap: 14,
        }}
      >
        <div className="st-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Dịch vụ chăm sóc</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#1d4ed8', marginTop: 4 }}>
            {report ? report.totalTasks : '—'}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Tổng lượt đặt trong kỳ</div>
        </div>

        <div className="st-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Đã hoàn thành</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#15803d', marginTop: 4 }}>
            {report ? report.completedTasks : '—'}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            Tỉ lệ hoàn thành: {report ? (report.completionRate !== null ? `${report.completionRate}%` : 'N/A') : '—'}
          </div>
        </div>

        <div className="st-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Đang xử lý</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#0f766e', marginTop: 4 }}>
            {report ? report.activeTasks : '—'}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Chờ phân công, đã phân công, đang làm</div>
        </div>

        <div className="st-card" style={{ padding: 16 }}>
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Đã hủy</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#dc2626', marginTop: 4 }}>
            {report ? report.cancelledTasks : '—'}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Hủy trước khi check-in</div>
        </div>
      </div>

      {/* Pure CSS bar chart: Caregiver tasks by type */}
      <div className="st-card" style={{ padding: 18 }}>
        <h3 style={{ margin: '0 0 14px 0' }}>Dịch vụ chăm sóc theo loại</h3>
        {!report || report.tasksByType.length === 0 ? (
          <div className="st-empty">Chưa có dữ liệu dịch vụ chăm sóc trong khoảng thời gian này.</div>
        ) : (
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-end',
              gap: 16,
              minHeight: 200,
              paddingTop: 24,
              borderBottom: '1px solid #e2e8f0',
              overflowX: 'auto',
            }}
          >
            {report.tasksByType.map((item) => {
              const pct = Math.max(4, Math.round((item.count / maxTaskCount) * 100))
              return (
                <div
                  key={item.taskTypeId}
                  style={{
                    flex: '1 0 96px',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 8,
                  }}
                >
                  <div style={{ fontSize: 13, fontWeight: 700, color: '#1e293b' }}>{item.count}</div>
                  <div
                    style={{
                      width: '100%',
                      maxWidth: 56,
                      height: 150,
                      display: 'flex',
                      alignItems: 'flex-end',
                      justifyContent: 'center',
                    }}
                  >
                    <div
                      style={{
                        width: '100%',
                        height: `${pct}%`,
                        background: 'linear-gradient(180deg, #2563eb 0%, #1d4ed8 100%)',
                        borderRadius: '6px 6px 0 0',
                        transition: 'height 0.25s ease',
                      }}
                    />
                  </div>
                  <div
                    style={{
                      fontSize: 12,
                      color: '#475569',
                      textAlign: 'center',
                      paddingBottom: 8,
                      lineHeight: 1.3,
                    }}
                  >
                    {item.taskName}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      {/* Services by caregiver table */}
      <div className="st-card st-table-wrap">
        <div style={{ padding: '14px 16px', borderBottom: '1px solid #e2e8f0' }}>
          <h3 style={{ margin: 0 }}>Dịch vụ theo người chăm sóc</h3>
        </div>
        <table className="st-table">
          <thead>
            <tr>
              <th>Người chăm sóc</th>
              <th>Dịch vụ được giao</th>
              <th>Hoàn thành</th>
            </tr>
          </thead>
          <tbody>
            {!loading &&
              (report?.tasksByCaregiver ?? []).map((row) => (
                <tr key={row.caregiverId}>
                  <td style={{ fontWeight: 600 }}>{row.caregiverName}</td>
                  <td>{row.total}</td>
                  <td style={{ color: '#15803d', fontWeight: 600 }}>{row.completed}</td>
                </tr>
              ))}
            {!loading && (report?.tasksByCaregiver.length ?? 0) === 0 && (
              <tr>
                <td colSpan={3} className="st-empty">
                  Chưa có dịch vụ nào được giao trong khoảng thời gian đã chọn.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  )
}

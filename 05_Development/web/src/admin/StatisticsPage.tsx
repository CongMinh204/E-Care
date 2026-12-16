import { useEffect, useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { fetchSuspicious, type StatCase, type SuspiciousReport } from '../api/admin/statistics'
import { errorMessage } from '../i18n/errors'
import { STAT_CATEGORY_LABEL } from '../i18n/labels'
import {
  CATEGORY_ORDER, accountLink, actionLine, auditLogLink, caseDescription, caseTitle, eventLine, incidentLine, isoDaysAgo,
  isoMonthStart, objectLine, showClock, showDate, showDay, whoLine,
} from './statisticsText'
import '../css/staff.css'
import '../css/statistics.css'

const MONTH = new Date().getMonth() + 1

/** AD_ThongKe — Administrator statistics (UC-50): the unusual events of a period, from the audit log. Read-only. */
export default function StatisticsPage() {
  const [from, setFrom] = useState(() => isoDaysAgo(7))
  const [to, setTo] = useState(() => isoDaysAgo(0))
  const [report, setReport] = useState<SuspiciousReport | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [categoryKey, setCategoryKey] = useState<string | null>(null)
  const [caseIndex, setCaseIndex] = useState(0)

  useEffect(() => {
    if (from > to) return
    let cancelled = false
    setLoading(true)
    fetchSuspicious(from, to)
      .then((data) => {
        if (cancelled) return
        setReport(data)
        setError(null)
        // Open the first sign that has cases (the first one when there are none).
        const first = CATEGORY_ORDER.find((k) => data.categories.some((c) => c.key === k && c.count > 0))
        setCategoryKey(first ?? CATEGORY_ORDER[0])
        setCaseIndex(0)
      })
      .catch((err) => { if (!cancelled) setError(errorMessage(err)) })
      .finally(() => { if (!cancelled) setLoading(false) })
    return () => { cancelled = true }
  }, [from, to])

  const rangeError = from > to ? 'Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.' : null
  const categories = useMemo(
    () => CATEGORY_ORDER.map((key) => report?.categories.find((c) => c.key === key) ?? { key, kind: 'SUSPICIOUS' as const, count: 0 }),
    [report])
  const maxCount = Math.max(1, ...categories.map((c) => c.count))
  const cases = useMemo<StatCase[]>(
    () => (report?.cases ?? []).filter((c) => c.category === categoryKey).sort((a, b) => b.at.localeCompare(a.at)),
    [report, categoryKey])
  const selected = cases[caseIndex] ?? null
  const selectedKind = categories.find((c) => c.key === categoryKey)?.kind ?? 'SUSPICIOUS'

  const pick = (key: string) => {
    setCategoryKey(key)
    setCaseIndex(0)
  }
  const quick = (days: number | 'month') => {
    setTo(isoDaysAgo(0))
    setFrom(days === 'month' ? isoMonthStart() : isoDaysAgo(days))
  }
  const quickOn = (days: number | 'month') =>
    to === isoDaysAgo(0) && from === (days === 'month' ? isoMonthStart() : isoDaysAgo(days))

  const account = selected ? accountLink(selected) : null

  return (
    <div className="st-page stat-page">
      <div className="st-card stat-filter">
        <label className="stat-date">
          <span className="st-muted">Từ ngày</span>
          <input type="date" value={from} max={to} onChange={(e) => e.target.value && setFrom(e.target.value)} />
        </label>
        <label className="stat-date">
          <span className="st-muted">Đến ngày</span>
          <input type="date" value={to} min={from} onChange={(e) => e.target.value && setTo(e.target.value)} />
        </label>
        <span className="stat-sep" />
        <div className="st-filters">
          {([[0, 'Hôm nay'], [3, '3 ngày'], [7, '7 ngày'], ['month', `Cả tháng ${MONTH}`]] as const).map(([days, label]) => (
            <button key={label} type="button" className={quickOn(days) ? 'st-pill st-pill--on' : 'st-pill'}
              onClick={() => quick(days)}>{label}</button>
          ))}
        </div>
      </div>

      {(rangeError || error) && <div className="st-msg st-msg--err">{rangeError ?? error}</div>}

      <div className="stat-grid">
        <div className="st-card stat-chart">
          <div className="stat-chart__head">
            <div>
              <h2>Số trường hợp theo dấu hiệu</h2>
              <div className="st-muted">Từ {showDate(from)} đến {showDate(to)}</div>
            </div>
            <div className="stat-total">
              <strong>{report?.total ?? 0}</strong> <span className="st-muted">trường hợp</span>
            </div>
            <div className="stat-legend">
              <span><i className="stat-dot stat-dot--red" /> Đáng ngờ</span>
              <span><i className="stat-dot stat-dot--blue" /> Thay đổi</span>
            </div>
          </div>
          <div className="stat-bars">
            {categories.map((c, i) => (
              <button key={c.key} type="button"
                className={`stat-bar stat-bar--${c.kind === 'SUSPICIOUS' ? 'red' : 'blue'}${categoryKey === c.key ? ' stat-bar--on' : ''}`}
                onClick={() => pick(c.key)}>
                <strong>{c.count}</strong>
                <span className="stat-bar__track">
                  <span className="stat-bar__fill" style={{ height: `${c.count === 0 ? 0 : Math.max(8, (c.count / maxCount) * 100)}%` }} />
                </span>
                <span className="stat-bar__label">{i + 1}. {STAT_CATEGORY_LABEL[c.key]}</span>
              </button>
            ))}
          </div>
        </div>

        <aside className={`st-card stat-detail stat-detail--${selectedKind === 'SUSPICIOUS' ? 'red' : 'blue'}`}>
          {selected === null ? (
            <div className="st-empty">{loading ? 'Đang tải…' : 'Không có trường hợp nào để xem.'}</div>
          ) : (
            <>
              <div className="stat-detail__head">
                <div className="stat-detail__top">
                  <span>{CATEGORY_ORDER.indexOf(selected.category) + 1}. {STAT_CATEGORY_LABEL[selected.category]}</span>
                  {selected.logId !== null && <span>Nhật ký #{selected.logId}</span>}
                </div>
                <h3>{caseTitle(selected)}</h3>
                <p>{caseDescription(selected)}</p>
              </div>
              <dl className="stat-facts">
                <div><dt>Lúc</dt><dd>{showClock(selected.at)} ngày {showDay(selected.at)}</dd></div>
                <div><dt>Đối tượng</dt><dd>{objectLine(selected)}</dd></div>
                <div><dt>Sự việc</dt><dd>{incidentLine(selected)}</dd></div>
                <div><dt>Hành động</dt><dd>{actionLine(selected)}</dd></div>
                <div><dt>Địa chỉ IP</dt><dd className="stat-mono">{selected.ip ?? '—'}</dd></div>
              </dl>
              {selected.logText && (
                <div className="stat-log">
                  <div className="st-muted">Nội dung ghi trong nhật ký</div>
                  <pre>{selected.logText}</pre>
                </div>
              )}
              <div className="stat-actions">
                <Link className="st-btn" to={auditLogLink(selected, from, to)}>Mở trong Nhật ký hệ thống</Link>
                {account && <Link className="st-btn st-btn--ghost" to={account}>Xem tài khoản</Link>}
              </div>
            </>
          )}
        </aside>

        <div className="st-card st-table-wrap stat-list">
          <div className="stat-list__head">
            <h2>{categoryKey ? STAT_CATEGORY_LABEL[categoryKey] : ''}</h2>
            <span className="st-muted">{cases.length} mục</span>
          </div>
          <table className="st-table">
            <thead>
              <tr><th>Lúc</th><th>Dấu hiệu</th><th>Ai và việc gì</th><th>Địa chỉ IP</th></tr>
            </thead>
            <tbody>
              {cases.length === 0 && (
                <tr><td colSpan={4} className="st-empty">
                  {loading ? 'Đang tải…' : 'Không có trường hợp nào trong khoảng này.'}
                </td></tr>
              )}
              {cases.map((c, i) => (
                <tr key={`${c.category}-${c.logId ?? i}-${c.at}`}
                  className={`st-row-click${i === caseIndex ? ' stat-row--on' : ''}`}
                  onClick={() => setCaseIndex(i)}>
                  <td><strong>{showClock(c.at)}</strong><small className="st-muted" style={{ display: 'block' }}>{showDate(c.at)}</small></td>
                  <td><span className={`stat-chip stat-chip--${selectedKind === 'SUSPICIOUS' ? 'red' : 'blue'}`}>
                    {STAT_CATEGORY_LABEL[c.category]}</span></td>
                  <td><strong>{whoLine(c)}</strong><small className="st-muted" style={{ display: 'block' }}>{eventLine(c)}</small></td>
                  <td className="stat-mono">{c.ip ?? '—'}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

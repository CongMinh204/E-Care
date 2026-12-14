import { Fragment, useCallback, useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import {
  exportAuditLogs,
  fetchAuditActions,
  fetchAuditLogs,
  type AuditLogFilter,
  type AuditLogPage as AuditLogPageData,
  type AuditLogRow,
} from '../api/admin/auditLog'
import { errorMessage, useI18n } from '../i18n/context'
import { Chip, IconSearch } from '../staff/StaffUi'
import { ROLE_CODES, actionLabel, roleLabel, targetLabel } from './auditLogLabels'
import '../css/staff.css'

const PAGE_SIZE = 20
const EMPTY: AuditLogFilter = { role: '', action: '', from: '', to: '', q: '' }
const pad2 = (n: number) => String(n).padStart(2, '0')

function showTime(iso: string): string {
  const d = new Date(iso)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

/** AD_NhatKy — Administrator audit log (UC-51, BR-21): read-only list with filters, detail and CSV export. */
export default function AuditLogPage() {
  const { t } = useI18n()
  const [draft, setDraft] = useState<AuditLogFilter>(EMPTY)
  const [filter, setFilter] = useState<AuditLogFilter>(EMPTY)
  const [page, setPage] = useState(0)
  const [data, setData] = useState<AuditLogPageData | null>(null)
  const [actions, setActions] = useState<string[]>([])
  const [openId, setOpenId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    fetchAuditActions().then(setActions).catch(() => setActions([]))
  }, [])

  const load = useCallback(async () => {
    setLoading(true)
    setError(null)
    try {
      setData(await fetchAuditLogs(filter, page, PAGE_SIZE))
      setOpenId(null)
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setLoading(false)
    }
  }, [filter, page, t])

  useEffect(() => {
    void load()
  }, [load])

  const apply = (e: FormEvent) => {
    e.preventDefault()
    if (draft.from && draft.to && draft.from > draft.to) {
      setError('Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.')
      return
    }
    setPage(0)
    setFilter(draft)
  }

  const clear = () => {
    setDraft(EMPTY)
    setPage(0)
    setFilter(EMPTY)
  }

  const exportCsv = async () => {
    setExporting(true)
    setError(null)
    try {
      const blob = await exportAuditLogs(filter)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'nhat-ky-he-thong.csv'
      link.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setExporting(false)
    }
  }

  const detailOf = (row: AuditLogRow) => (
    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
      <div><div className="st-muted">Thời điểm</div>{showTime(row.createdAt)}</div>
      <div><div className="st-muted">Người dùng</div>{row.actorName} · {row.actorPhone}</div>
      <div><div className="st-muted">Hành động</div>{actionLabel(row.actionType)} <small className="st-muted">({row.actionType})</small></div>
      <div><div className="st-muted">Đối tượng</div>{targetLabel(row.targetEntity, row.targetId, row.targetLabel)}</div>
      <div><div className="st-muted">Địa chỉ IP</div>{row.ipAddress ?? '—'}</div>
      <div style={{ gridColumn: '1 / -1' }}>
        <div className="st-muted">Chi tiết</div>
        {row.details ?? 'Không có chi tiết thêm.'}
      </div>
    </div>
  )

  const rows = data?.items ?? []
  const totalPages = data?.totalPages ?? 0

  return (
    <div className="st-page">
      <form className="st-card" onSubmit={apply}
        style={{ padding: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
        <div className="st-field" style={{ flex: '1 1 240px' }}>
          <label htmlFor="al-q">Tìm kiếm</label>
          <div className="st-input-icon">
            <IconSearch />
            <input id="al-q" className="st-input" placeholder="Tìm theo người dùng hoặc đối tượng" value={draft.q}
              onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
          </div>
        </div>
        <div className="st-field">
          <label htmlFor="al-role">Vai trò</label>
          <select id="al-role" className="st-input" value={draft.role}
            onChange={(e) => setDraft({ ...draft, role: e.target.value })}>
            <option value="">Tất cả</option>
            {ROLE_CODES.map((r) => <option key={r} value={r}>{roleLabel(r)}</option>)}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="al-action">Hành động</label>
          <select id="al-action" className="st-input" value={draft.action}
            onChange={(e) => setDraft({ ...draft, action: e.target.value })}>
            <option value="">Tất cả</option>
            {actions.map((a) => <option key={a} value={a}>{actionLabel(a)}</option>)}
          </select>
        </div>
        <div className="st-field">
          <label htmlFor="al-from">Từ ngày</label>
          <input id="al-from" type="date" className="st-input" value={draft.from}
            onChange={(e) => setDraft({ ...draft, from: e.target.value })} />
        </div>
        <div className="st-field">
          <label htmlFor="al-to">Đến ngày</label>
          <input id="al-to" type="date" className="st-input" value={draft.to}
            onChange={(e) => setDraft({ ...draft, to: e.target.value })} />
        </div>
        <button type="submit" className="st-btn" disabled={loading}>Lọc</button>
        <button type="button" className="st-btn st-btn--ghost" onClick={clear}>Xóa lọc</button>
        <button type="button" className="st-btn st-btn--ghost" onClick={() => void exportCsv()} disabled={exporting}>
          {exporting ? 'Đang xuất...' : 'Xuất nhật ký'}
        </button>
      </form>

      {error && <div className="st-msg st-msg--err">{error}</div>}

      <div className="st-card st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>Thời điểm</th>
              <th>Người dùng</th>
              <th>Hành động</th>
              <th>Đối tượng</th>
              <th>Kết quả</th>
            </tr>
          </thead>
          <tbody>
            {!loading && rows.map((row) => (
              <Fragment key={row.logId}>
                <tr className="st-row-click" onClick={() => setOpenId(openId === row.logId ? null : row.logId)}>
                  <td>{showTime(row.createdAt)}</td>
                  <td>
                    <strong>{row.actorName}</strong>
                    <small style={{ display: 'block' }} className="st-muted">{roleLabel(row.actorRole)}</small>
                  </td>
                  <td>{actionLabel(row.actionType)}</td>
                  <td>{targetLabel(row.targetEntity, row.targetId, row.targetLabel)}</td>
                  <td>
                    <Chip tone={row.result === 'SUCCESS' ? 'green' : 'red'}>
                      {row.result === 'SUCCESS' ? 'Thành công' : 'Thất bại'}
                    </Chip>
                  </td>
                </tr>
                {openId === row.logId && (
                  <tr>
                    <td colSpan={5} style={{ background: '#f3f6fb', padding: 16 }}>{detailOf(row)}</td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={5} className="st-empty">Không có dòng nhật ký nào.</td></tr>
            )}
          </tbody>
        </table>
        {data && data.totalElements > 0 && (
          <div className="st-pagination">
            <span>{data.totalElements} dòng · bấm vào một dòng để xem chi tiết</span>
            <div className="st-pagination__pages">
              <button type="button" className="st-pg" disabled={page <= 0} onClick={() => setPage(page - 1)}>Trước</button>
              <span style={{ padding: '0 8px' }}>{page + 1} / {Math.max(totalPages, 1)}</span>
              <button type="button" className="st-pg" disabled={page + 1 >= totalPages}
                onClick={() => setPage(page + 1)}>Sau</button>
            </div>
          </div>
        )}
      </div>
      <p className="st-muted" style={{ margin: 0 }}>Nhật ký chỉ xem, không sửa hoặc xóa.</p>
    </div>
  )
}

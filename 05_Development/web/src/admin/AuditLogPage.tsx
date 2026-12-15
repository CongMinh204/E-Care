import { Fragment, useCallback, useEffect, useMemo, useState } from 'react'
import type { FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  EMPTY_FILTER,
  exportAuditLogs,
  fetchAuditActions,
  fetchAuditLogs,
  fetchFailedLogins,
  type AuditLogFilter,
  type AuditLogPage as AuditLogPageData,
  type AuditLogRow,
  type FailedLoginSummary,
} from '../api/admin/auditLog'
import { errorMessage } from '../i18n/errors'
import { SearchSelect } from '../components/SearchSelect'
import { Chip, IconSearch } from '../staff/StaffUi'
import { ROLE_CODES, actionLabel, roleLabel, targetLabel } from './auditLogLabels'
import '../css/staff.css'

const PAGE_SIZE = 20
const pad2 = (n: number) => String(n).padStart(2, '0')

function showTime(iso: string): string {
  const d = new Date(iso)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(d.getHours())}:${pad2(d.getMinutes())}:${pad2(d.getSeconds())}`
}

function daysAgo(n: number): string {
  const d = new Date()
  d.setDate(d.getDate() - n)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

/**
 * The ready-made views for the questions an administrator has to answer: who read a record, who guessed a
 * password, who changed a prescription or the responsible doctor, what an unlocked account did afterwards.
 */
type TabKey = 'all' | 'access' | 'logins' | 'prescriptions' | 'doctor' | 'accounts'
const TABS: { key: TabKey; label: string; hint: string }[] = [
  { key: 'all', label: 'Tất cả', hint: '' },
  { key: 'access', label: 'Truy cập hồ sơ', hint: 'Ai đã xem hồ sơ của một bệnh nhân, lúc nào. Nhập tên, mã hoặc số điện thoại bệnh nhân để lọc.' },
  { key: 'logins', label: 'Đăng nhập', hint: 'Đăng nhập thất bại và thành công, kèm địa chỉ IP, để phát hiện dò mật khẩu.' },
  { key: 'prescriptions', label: 'Đơn thuốc', hint: 'Ai kê, sửa hoặc ngừng đơn thuốc, giá trị trước và sau khi sửa.' },
  { key: 'doctor', label: 'Đổi bác sĩ phụ trách', hint: 'Ai đổi bác sĩ phụ trách của bệnh nhân, từ bác sĩ nào sang bác sĩ nào.' },
  { key: 'accounts', label: 'Khóa / mở tài khoản', hint: 'Ai khóa hoặc mở khóa tài khoản. Bấm "Xem hoạt động sau đó" để xem tài khoản đã làm gì.' },
]

const PRESCRIPTION_ACTIONS = 'CREATE_PRESCRIPTION,UPDATE_PRESCRIPTION,STOP_PRESCRIPTION'
const LOGIN_ACTIONS = 'LOGIN_FAILED,LOGIN'
const ACCOUNT_ACTIONS = 'ACCOUNT_LOCK,ACCOUNT_UNLOCK'

/** AD_NhatKy — Administrator audit log (UC-51, BR-21): read-only list with ready-made views, filters and CSV export. */
export default function AuditLogPage() {
  // The statistics screen opens this one with a ready filter (action, accountId, ip, patient, from, to).
  const [searchParams] = useSearchParams()
  const [fromAddress] = useState<AuditLogFilter>(() => ({
    ...EMPTY_FILTER,
    action: searchParams.get('action') ?? '',
    accountId: searchParams.get('accountId') ?? '',
    ip: searchParams.get('ip') ?? '',
    patient: searchParams.get('patient') ?? '',
    from: searchParams.get('from') ?? '',
    to: searchParams.get('to') ?? '',
  }))
  const [tab, setTab] = useState<TabKey>('all')
  const [draft, setDraft] = useState<AuditLogFilter>(fromAddress)
  const [filter, setFilter] = useState<AuditLogFilter>(fromAddress)
  const [followed, setFollowed] = useState<string | null>(null)
  const [page, setPage] = useState(0)
  const [data, setData] = useState<AuditLogPageData | null>(null)
  const [actions, setActions] = useState<string[]>([])
  const [failed, setFailed] = useState<FailedLoginSummary | null>(null)
  const [openId, setOpenId] = useState<number | null>(null)
  const [loading, setLoading] = useState(true)
  const [exporting, setExporting] = useState(false)
  const [error, setError] = useState<string | null>(null)

  // Action codes of the whole log (the tab views need them) ...
  useEffect(() => {
    fetchAuditActions().then(setActions).catch(() => setActions([]))
  }, [])

  // ... and the ones the "Hành động" list offers: only what the chosen role does.
  const [roleActions, setRoleActions] = useState<string[]>([])
  useEffect(() => {
    fetchAuditActions(draft.role).then(setRoleActions).catch(() => setRoleActions([]))
  }, [draft.role])

  const roleOptions = useMemo(() => ROLE_CODES.map((r) => ({ value: r, label: roleLabel(r) })), [])
  const actionOptions = useMemo(
    () => roleActions.map((a) => ({ value: a, label: actionLabel(a) }))
      .sort((a, b) => a.label.localeCompare(b.label, 'vi')),
    [roleActions])

  /** Choosing another role drops the chosen action when that role never does it. */
  const chooseRole = async (role: string) => {
    let list: string[] = []
    try {
      list = await fetchAuditActions(role)
    } catch {
      list = []
    }
    setRoleActions(list)
    setDraft((d) => ({ ...d, role, action: list.includes(d.action) ? d.action : '' }))
  }

  // The action codes a view stands for. "Truy cập hồ sơ" = every VIEW_ code the log knows.
  const actionsOfTab = useMemo<Record<TabKey, string>>(() => ({
    all: '',
    access: actions.filter((a) => a.startsWith('VIEW_')).join(','),
    logins: LOGIN_ACTIONS,
    prescriptions: PRESCRIPTION_ACTIONS,
    doctor: 'RESPONSIBLE_DOCTOR_CHANGE',
    accounts: ACCOUNT_ACTIONS,
  }), [actions])

  const effective = useMemo<AuditLogFilter>(
    () => ({ ...filter, action: filter.action || actionsOfTab[tab] }),
    [filter, tab, actionsOfTab])

  const load = useCallback(async () => {
    if (tab === 'access' && !effective.action) return // wait until the action codes are known
    setLoading(true)
    setError(null)
    try {
      setData(await fetchAuditLogs(effective, page, PAGE_SIZE))
      setOpenId(null)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setLoading(false)
    }
  }, [effective, page, tab])

  useEffect(() => {
    void load()
  }, [load])

  // Password guessing overview of the "Đăng nhập" view (last 7 days unless a date is chosen).
  useEffect(() => {
    if (tab !== 'logins') return
    fetchFailedLogins(filter.from || daysAgo(7), filter.to || daysAgo(0))
      .then(setFailed)
      .catch(() => setFailed(null))
  }, [tab, filter.from, filter.to])

  const chooseTab = (key: TabKey) => {
    setTab(key)
    setPage(0)
    setFollowed(null)
    setDraft(EMPTY_FILTER)
    setFilter(EMPTY_FILTER)
  }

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
    setFollowed(null)
    setDraft(EMPTY_FILTER)
    setPage(0)
    setFilter(EMPTY_FILTER)
  }

  /** "What did this account do after it was unlocked": all entries by or about it from that moment on. */
  const followAccount = (row: AuditLogRow) => {
    if (row.targetId === null) return
    const next = { ...EMPTY_FILTER, accountId: String(row.targetId), after: row.createdAt.slice(0, 19) }
    setTab('all')
    setPage(0)
    setDraft(next)
    setFilter(next)
    setFollowed(`${row.actionType === 'ACCOUNT_UNLOCK' ? 'Mở khóa' : 'Khóa'} lúc ${showTime(row.createdAt)}`)
  }

  const showIp = (ip: string) => {
    const next = { ...EMPTY_FILTER, ip }
    setTab('all')
    setPage(0)
    setDraft(next)
    setFilter(next)
    setFollowed(null)
  }

  const exportCsv = async () => {
    setExporting(true)
    setError(null)
    try {
      const blob = await exportAuditLogs(effective)
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = 'nhat-ky-he-thong.csv'
      link.click()
      URL.revokeObjectURL(url)
    } catch (err) {
      setError(errorMessage(err))
    } finally {
      setExporting(false)
    }
  }

  const actorCell = (row: AuditLogRow) =>
    row.actorName === null ? (
      <>
        <strong>Không có tài khoản</strong>
        <small style={{ display: 'block' }} className="st-muted">
          Đã nhập: {row.attemptedIdentifier ?? '—'}
        </small>
      </>
    ) : (
      <>
        <strong>{row.actorName}</strong>
        <small style={{ display: 'block' }} className="st-muted">{roleLabel(row.actorRole ?? '')}</small>
      </>
    )

  /** The details are written as "a; b; c": one line each, the not-responsible mark is shown as a chip instead. */
  const detailLines = (details: string | null) =>
    (details ?? '').replace('[NOT_RESPONSIBLE]', '').split('; ').map((s) => s.trim()).filter(Boolean)

  const detailOf = (row: AuditLogRow) => {
    const lines = detailLines(row.details)
    return (
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 12 }}>
        <div><div className="st-muted">Thời điểm</div>{showTime(row.createdAt)}</div>
        <div>
          <div className="st-muted">Người dùng</div>
          {row.actorName === null
            ? `Không có tài khoản (đã nhập ${row.attemptedIdentifier ?? '—'})`
            : `${row.actorName} · ${row.actorPhone}`}
        </div>
        <div><div className="st-muted">Hành động</div>{actionLabel(row.actionType)} <small className="st-muted">({row.actionType})</small></div>
        <div><div className="st-muted">Đối tượng</div>{targetLabel(row.targetEntity, row.targetId, row.targetLabel)}</div>
        <div><div className="st-muted">Bệnh nhân liên quan</div>{row.patientLabel ?? '—'}</div>
        <div><div className="st-muted">Địa chỉ IP</div>{row.ipAddress ?? '—'}</div>
        <div style={{ gridColumn: '1 / -1' }}>
          <div className="st-muted">Chi tiết</div>
          {row.notResponsible && (
            <div style={{ margin: '4px 0' }}><Chip tone="red">Bác sĩ này không phải bác sĩ phụ trách</Chip></div>
          )}
          {lines.length === 0 ? 'Không có chi tiết thêm.' : lines.map((l, i) => <div key={i}>{l}</div>)}
        </div>
      </div>
    )
  }

  const rows = data?.items ?? []
  const totalPages = data?.totalPages ?? 0
  const hint = TABS.find((x) => x.key === tab)?.hint

  return (
    <div className="st-page">
      <div className="al-tabs" role="tablist">
        {TABS.map((x) => (
          <button key={x.key} type="button" role="tab" aria-selected={tab === x.key}
            className={`al-tab${tab === x.key ? ' al-tab--on' : ''}`} onClick={() => chooseTab(x.key)}>
            {x.label}
          </button>
        ))}
      </div>
      {hint && <p className="st-muted" style={{ margin: 0 }}>{hint}</p>}

      <form className="st-card" onSubmit={apply}
        style={{ padding: 16, display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: 12 }}>
        <div className="st-field" style={{ flex: '1 1 220px' }}>
          <label htmlFor="al-q">Tìm kiếm</label>
          <div className="st-input-icon">
            <IconSearch />
            <input id="al-q" className="st-input" placeholder="Người dùng hoặc đối tượng" value={draft.q}
              onChange={(e) => setDraft({ ...draft, q: e.target.value })} />
          </div>
        </div>
        <div className="st-field" style={{ flex: '1 1 200px' }}>
          <label htmlFor="al-patient">Bệnh nhân</label>
          <input id="al-patient" className="st-input" placeholder="Tên, mã hoặc số điện thoại" value={draft.patient}
            onChange={(e) => setDraft({ ...draft, patient: e.target.value })} />
        </div>
        <div className="st-field">
          <label htmlFor="al-role">Vai trò</label>
          <SearchSelect id="al-role" value={draft.role} options={roleOptions}
            onChange={(v) => void chooseRole(v)} searchPlaceholder="Tìm vai trò..." />
        </div>
        {tab === 'all' && (
          <div className="st-field">
            <label htmlFor="al-action">Hành động</label>
            <SearchSelect id="al-action" value={draft.action} options={actionOptions}
              onChange={(v) => setDraft({ ...draft, action: v })} searchPlaceholder="Tìm hành động..."
              emptyText="Vai trò này chưa có hành động nào" />
          </div>
        )}
        <div className="st-field" style={{ width: 140 }}>
          <label htmlFor="al-ip">Địa chỉ IP</label>
          <input id="al-ip" className="st-input" placeholder="Ví dụ 10.0.0.9" value={draft.ip}
            onChange={(e) => setDraft({ ...draft, ip: e.target.value })} />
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
        {tab === 'access' && (
          <label className="st-check" style={{ alignSelf: 'center' }}>
            <input type="checkbox" checked={draft.notResponsible}
              onChange={(e) => setDraft({ ...draft, notResponsible: e.target.checked })} />
            Chỉ bác sĩ không phụ trách
          </label>
        )}
        <button type="submit" className="st-btn" disabled={loading}>Lọc</button>
        <button type="button" className="st-btn st-btn--ghost" onClick={clear}>Xóa lọc</button>
        <button type="button" className="st-btn st-btn--ghost" onClick={() => void exportCsv()} disabled={exporting}>
          {exporting ? 'Đang xuất...' : 'Xuất nhật ký'}
        </button>
      </form>

      {followed && (
        <div className="st-msg st-msg--ok">
          Đang xem hoạt động của tài khoản (mã {filter.accountId}) từ lúc: {followed}. Bấm "Xóa lọc" để quay lại.
        </div>
      )}
      {error && <div className="st-msg st-msg--err">{error}</div>}

      {tab === 'logins' && failed && (
        <div className="st-card st-table-wrap">
          <div style={{ padding: '12px 16px' }}>
            <strong>Đăng nhập thất bại theo tài khoản</strong>
            <small className="st-muted" style={{ display: 'block' }}>
              Đáng ngờ: từ 5 lần thất bại trong {failed.windowMinutes} phút. Cột "Đăng nhập sau đó" cho biết có đăng
              nhập thành công sau lần thất bại cuối hay không và từ IP nào.
            </small>
          </div>
          <table className="st-table">
            <thead>
              <tr><th>Tài khoản</th><th>Số lần</th><th>Nhiều nhất / {failed.windowMinutes} phút</th><th>IP</th>
                <th>Lần cuối</th><th>Đăng nhập sau đó</th><th /></tr>
            </thead>
            <tbody>
              {failed.accounts.slice(0, 10).map((a) => (
                <tr key={a.accountId ?? a.label}>
                  <td>{a.label}{!a.knownAccount && <small className="st-muted" style={{ display: 'block' }}>Không có tài khoản này</small>}</td>
                  <td>{a.failures}</td>
                  <td>{a.suspicious ? <Chip tone="red">{a.maxInWindow}</Chip> : a.maxInWindow}</td>
                  <td>{a.ips.join(', ') || '—'}</td>
                  <td>{showTime(a.lastAt)}</td>
                  <td>{a.loginAfterAt ? `${showTime(a.loginAfterAt)} · ${a.loginAfterIp ?? '—'}` : '—'}</td>
                  <td>{a.accountId !== null && (
                    <a className="st-link" href="/admin/accounts">Mở trang tài khoản</a>)}</td>
                </tr>
              ))}
              {failed.accounts.length === 0 && (
                <tr><td colSpan={7} className="st-empty">Không có đăng nhập thất bại trong khoảng thời gian này.</td></tr>
              )}
            </tbody>
          </table>
          <div style={{ padding: '12px 16px' }}>
            <strong>Theo địa chỉ IP</strong>
            <small className="st-muted" style={{ display: 'block' }}>
              Một IP thử nhiều tài khoản khác nhau thường là dò số điện thoại.
            </small>
          </div>
          <table className="st-table">
            <thead>
              <tr><th>IP</th><th>Số lần</th><th>Số tài khoản khác nhau</th><th>Nhiều nhất / {failed.windowMinutes} phút</th>
                <th>Lần cuối</th><th /></tr>
            </thead>
            <tbody>
              {failed.ips.slice(0, 10).map((i) => (
                <tr key={i.ip}>
                  <td>{i.ip || '—'}</td>
                  <td>{i.failures}</td>
                  <td>{i.distinctAccounts}</td>
                  <td>{i.suspicious ? <Chip tone="red">{i.maxInWindow}</Chip> : i.maxInWindow}</td>
                  <td>{showTime(i.lastAt)}</td>
                  <td>{i.ip && <button type="button" className="st-link" onClick={() => showIp(i.ip)}>Xem nhật ký của IP</button>}</td>
                </tr>
              ))}
              {failed.ips.length === 0 && (
                <tr><td colSpan={6} className="st-empty">Không có dữ liệu.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      )}

      <div className="st-card st-table-wrap">
        <table className="st-table">
          <thead>
            <tr>
              <th>Thời điểm</th>
              <th>Người dùng</th>
              <th>Hành động</th>
              <th>Đối tượng</th>
              <th>Bệnh nhân</th>
              <th>IP</th>
              <th>Kết quả</th>
              {tab === 'accounts' && <th />}
            </tr>
          </thead>
          <tbody>
            {!loading && rows.map((row) => (
              <Fragment key={row.logId}>
                <tr className="st-row-click" onClick={() => setOpenId(openId === row.logId ? null : row.logId)}>
                  <td>{showTime(row.createdAt)}</td>
                  <td>{actorCell(row)}</td>
                  <td>
                    {actionLabel(row.actionType)}
                    {row.notResponsible && <div><Chip tone="red">Không phụ trách</Chip></div>}
                  </td>
                  <td>{targetLabel(row.targetEntity, row.targetId, row.targetLabel)}</td>
                  <td>{row.patientLabel ?? '—'}</td>
                  <td>{row.ipAddress ?? '—'}</td>
                  <td>
                    <Chip tone={row.result === 'SUCCESS' ? 'green' : 'red'}>
                      {row.result === 'SUCCESS' ? 'Thành công' : 'Thất bại'}
                    </Chip>
                  </td>
                  {tab === 'accounts' && (
                    <td>
                      <button type="button" className="st-link"
                        onClick={(e) => { e.stopPropagation(); followAccount(row) }}>
                        Xem hoạt động sau đó
                      </button>
                    </td>
                  )}
                </tr>
                {openId === row.logId && (
                  <tr>
                    <td colSpan={tab === 'accounts' ? 8 : 7} style={{ background: '#f3f6fb', padding: 16 }}>
                      {detailOf(row)}
                    </td>
                  </tr>
                )}
              </Fragment>
            ))}
            {!loading && rows.length === 0 && (
              <tr><td colSpan={8} className="st-empty">Không có dòng nhật ký nào.</td></tr>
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

import { useCallback, useEffect, useMemo, useState } from 'react'
import {
  getStaffCaregiverTaskDetail,
  listStaffCaregiverTasks,
  notifyStaffCaregiverLate,
  type CareTaskStatus,
  type StaffCareTaskDetail,
  type StaffCareTaskItem,
  type StaffCareTaskListResponse,
} from '../api/staff/caregiverTasks'
import { PAGE_SIZE, Pagination } from '../components/Pagination'
import { errorMessage, useI18n } from '../i18n/context'
import { Chip, IconSearch } from './StaffUi'

const STATUS_TABS: { key: string; label: string }[] = [
  { key: '', label: 'Tất cả' },
  { key: 'Assigned', label: 'Đã phân công' },
  { key: 'In Progress', label: 'Đang thực hiện' },
  { key: 'Completed', label: 'Hoàn thành' },
  { key: 'Cancelled', label: 'Đã hủy' },
]

const STATUS_META: Record<
  CareTaskStatus,
  { label: string; tone: 'blue' | 'amber' | 'green' | 'grey' | 'red' }
> = {
  Requested: { label: 'Đã yêu cầu', tone: 'grey' },
  Assigned: { label: 'Đã phân công', tone: 'blue' },
  'In Progress': { label: 'Đang thực hiện', tone: 'amber' },
  Completed: { label: 'Hoàn thành', tone: 'green' },
  Cancelled: { label: 'Đã hủy', tone: 'grey' },
}

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`
}

function formatRange(startIso: string, endIso: string): string {
  const s = new Date(startIso)
  const e = new Date(endIso)
  return `${pad2(s.getDate())}/${pad2(s.getMonth() + 1)}, ${pad2(s.getHours())}:${pad2(
    s.getMinutes(),
  )} - ${pad2(e.getHours())}:${pad2(e.getMinutes())}`
}

function formatDateTime(iso: string | null): string {
  if (!iso) return '—'
  const d = new Date(iso)
  return `${pad2(d.getDate())}/${pad2(d.getMonth() + 1)}/${d.getFullYear()} ${pad2(
    d.getHours(),
  )}:${pad2(d.getMinutes())}`
}

function toIsoDateKey(iso: string): string {
  const d = new Date(iso)
  return `${d.getFullYear()}-${pad2(d.getMonth() + 1)}-${pad2(d.getDate())}`
}

function feedbackLabel(type?: string | null): string {
  switch (type) {
    case 'NOT_ARRIVED':
      return 'Người chăm sóc chưa đến'
    case 'LATE':
      return 'Đến muộn'
    case 'QUALITY_ISSUE':
      return 'Chất lượng chưa hài lòng'
    case 'SATISFIED':
      return 'Hài lòng'
    case 'OTHER':
      return 'Phản hồi khác'
    default:
      return type ?? ''
  }
}

/** ST_CongViec — Unified Staff caregiver tasks monitor & summary KPIs (no chart). */
export default function CaregiverTasksPage() {
  const { t } = useI18n()
  const [status, setStatus] = useState('')
  const [fromDate, setFromDate] = useState('')
  const [toDate, setToDate] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [page, setPage] = useState(0)
  const [data, setData] = useState<StaffCareTaskListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  const [selected, setSelected] = useState<StaffCareTaskDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [lateEta, setLateEta] = useState('15')
  const [lateNote, setLateNote] = useState('')
  const [notifyingLate, setNotifyingLate] = useState(false)
  const [lateMsg, setLateMsg] = useState<{ ok: boolean; text: string } | null>(null)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  const loadList = useCallback(async () => {
    setLoading(true)
    setErrMsg(null)
    try {
      const res = await listStaffCaregiverTasks({ search: debouncedSearch })
      setData(res)
    } catch (err) {
      setErrMsg(errorMessage(t, err))
    } finally {
      setLoading(false)
    }
  }, [debouncedSearch, t])

  useEffect(() => {
    setPage(0)
  }, [status, fromDate, toDate, debouncedSearch])

  useEffect(() => {
    void loadList()
  }, [loadList])

  const dateInvalid = Boolean(fromDate && toDate && fromDate > toDate)

  const dateFilteredItems = useMemo(() => {
    const items = data?.items ?? []
    if (dateInvalid) return []
    if (!fromDate && !toDate) return items
    return items.filter((item) => {
      const key = toIsoDateKey(item.preferredStart)
      if (fromDate && key < fromDate) return false
      if (toDate && key > toDate) return false
      return true
    })
  }, [data, fromDate, toDate, dateInvalid])

  const kpis = useMemo(() => {
    const total = dateFilteredItems.length
    let assigned = 0
    let inProgress = 0
    let completed = 0
    let cancelled = 0
    let late = 0
    let withFeedback = 0
    for (const item of dateFilteredItems) {
      if (item.status === 'Assigned') assigned++
      else if (item.status === 'In Progress') inProgress++
      else if (item.status === 'Completed') completed++
      else if (item.status === 'Cancelled') cancelled++
      if (item.isLate) late++
      if (item.customerFeedbackType) withFeedback++
    }
    const nonCancelled = total - cancelled
    const completionRate =
      nonCancelled > 0 ? Math.round((completed * 1000) / nonCancelled) / 10 : null
    return { total, assigned, inProgress, completed, late, withFeedback, completionRate }
  }, [dateFilteredItems])

  const shownItems = useMemo(() => {
    if (!status) return dateFilteredItems
    if (status === 'LATE') return dateFilteredItems.filter((item) => Boolean(item.isLate))
    if (status === 'FEEDBACK') return dateFilteredItems.filter((item) => Boolean(item.customerFeedbackType))
    return dateFilteredItems.filter((item) => item.status === status)
  }, [dateFilteredItems, status])

  const pageCount = Math.max(1, Math.ceil(shownItems.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const pagedItems = shownItems.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE)

  const openDetail = async (item: StaffCareTaskItem) => {
    setDetailLoading(true)
    setLateMsg(null)
    setLateEta('15')
    setLateNote('')
    try {
      const detail = await getStaffCaregiverTaskDetail(item.id)
      setSelected(detail)
    } catch (err) {
      setErrMsg(errorMessage(t, err))
    } finally {
      setDetailLoading(false)
    }
  }

  const handleNotifyLate = async () => {
    if (!selected) return
    const trimmedEta = lateEta.trim()
    const parsedEta = trimmedEta ? Number.parseInt(trimmedEta, 10) : undefined
    if (trimmedEta && (!Number.isFinite(parsedEta) || (parsedEta ?? 0) < 1 || (parsedEta ?? 0) > 240)) {
      setLateMsg({ ok: false, text: 'Thời gian dự kiến trễ thêm phải từ 1 đến 240 phút.' })
      return
    }
    setNotifyingLate(true)
    setLateMsg(null)
    try {
      const updated = await notifyStaffCaregiverLate(selected.id, {
        etaMinutes: parsedEta,
        note: lateNote.trim() || undefined,
      })
      setSelected(updated)
      setLateNote('')
      setLateMsg({ ok: true, text: 'Đã gửi thông báo đến muộn cho người cao tuổi và gia đình.' })
      void loadList()
    } catch (err) {
      setLateMsg({ ok: false, text: errorMessage(t, err) })
    } finally {
      setNotifyingLate(false)
    }
  }

  return (
    <div className="st-page">
      {/* 4 clickable summary KPI cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))',
          gap: 14,
        }}
      >
        <button
          type="button"
          className="st-card"
          onClick={() => setStatus('')}
          style={{
            padding: 16,
            textAlign: 'left',
            cursor: 'pointer',
            outline: status === '' ? '2px solid #2563eb' : undefined,
          }}
        >
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Tổng công việc</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#0f172a', marginTop: 4 }}>
            {kpis.total}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            Tỉ lệ hoàn thành: {kpis.completionRate !== null ? `${kpis.completionRate}%` : 'N/A'}
          </div>
        </button>

        <button
          type="button"
          className="st-card"
          onClick={() => setStatus(status === 'Assigned' ? '' : 'Assigned')}
          style={{
            padding: 16,
            textAlign: 'left',
            cursor: 'pointer',
            outline: status === 'Assigned' ? '2px solid #2563eb' : undefined,
          }}
        >
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Đã phân công</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#1d4ed8', marginTop: 4 }}>
            {kpis.assigned}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Chờ thực hiện</div>
        </button>

        <button
          type="button"
          className="st-card"
          onClick={() => setStatus(status === 'In Progress' ? '' : 'In Progress')}
          style={{
            padding: 16,
            textAlign: 'left',
            cursor: 'pointer',
            outline: status === 'In Progress' ? '2px solid #d97706' : undefined,
          }}
        >
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Đang thực hiện</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#d97706', marginTop: 4 }}>
            {kpis.inProgress}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>Đã check-in</div>
        </button>

        <button
          type="button"
          className="st-card"
          onClick={() => setStatus(status === 'Completed' ? '' : 'Completed')}
          style={{
            padding: 16,
            textAlign: 'left',
            cursor: 'pointer',
            outline: status === 'Completed' ? '2px solid #15803d' : undefined,
          }}
        >
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Hoàn thành</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#15803d', marginTop: 4 }}>
            {kpis.completed}
          </div>
          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
            Hôm nay: {data?.completedTodayCount ?? 0}
          </div>
        </button>
      </div>

      {/* Date range + status filter tabs + search + refresh */}
      <div className="st-card" style={{ padding: 14, display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'flex-end' }}>
          <div className="st-field" style={{ minWidth: 160 }}>
            <label htmlFor="cg-from">Từ ngày</label>
            <input
              id="cg-from"
              type="date"
              className="st-input"
              value={fromDate}
              onChange={(e) => setFromDate(e.target.value)}
            />
          </div>
          <div className="st-field" style={{ minWidth: 160 }}>
            <label htmlFor="cg-to">Đến ngày</label>
            <input
              id="cg-to"
              type="date"
              className="st-input"
              value={toDate}
              onChange={(e) => setToDate(e.target.value)}
            />
          </div>
          {(fromDate || toDate) && (
            <button
              type="button"
              className="st-btn st-btn--ghost"
              onClick={() => {
                setFromDate('')
                setToDate('')
              }}
            >
              Xóa ngày
            </button>
          )}
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginLeft: 'auto', flexWrap: 'wrap' }}>
            <label className="st-search">
              <IconSearch />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Tìm theo dịch vụ, người chăm sóc..."
              />
            </label>
          </div>
        </div>

        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {STATUS_TABS.map((tab) => (
            <button
              key={tab.key || 'all'}
              type="button"
              className={status === tab.key ? 'st-btn' : 'st-btn st-btn--ghost'}
              onClick={() => setStatus(tab.key)}
            >
              {tab.label}
            </button>
          ))}
          {kpis.late > 0 && (
            <button
              type="button"
              className={status === 'LATE' ? 'st-btn' : 'st-btn st-btn--ghost'}
              style={
                status === 'LATE'
                  ? { backgroundColor: '#dc2626', borderColor: '#dc2626' }
                  : { color: '#dc2626', borderColor: '#fecaca' }
              }
              onClick={() => setStatus(status === 'LATE' ? '' : 'LATE')}
            >
              Đến muộn ({kpis.late})
            </button>
          )}
          {kpis.withFeedback > 0 && (
            <button
              type="button"
              className={status === 'FEEDBACK' ? 'st-btn' : 'st-btn st-btn--ghost'}
              style={
                status === 'FEEDBACK'
                  ? { backgroundColor: '#b45309', borderColor: '#b45309' }
                  : { color: '#b45309', borderColor: '#fde68a' }
              }
              onClick={() => setStatus(status === 'FEEDBACK' ? '' : 'FEEDBACK')}
            >
              Có phản hồi ({kpis.withFeedback})
            </button>
          )}
        </div>
      </div>

      {dateInvalid && (
        <div className="st-msg st-msg--err">Ngày bắt đầu phải nhỏ hơn hoặc bằng ngày kết thúc.</div>
      )}
      {errMsg && <div className="st-msg st-msg--err">{errMsg}</div>}

      <div className={selected ? 'st-split' : undefined}>
        <div className="st-card st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th>Dịch vụ</th>
                <th>Người cao tuổi</th>
                <th>Thời gian</th>
                <th>Người chăm sóc</th>
                <th>Trạng thái</th>
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={5} className="st-empty">
                    {t('common.loading')}
                  </td>
                </tr>
              )}
              {!loading &&
                pagedItems.map((item) => {
                  const meta = STATUS_META[item.status] ?? { label: item.status, tone: 'grey' as const }
                  const isSelected = selected?.id === item.id
                  return (
                    <tr
                      key={item.id}
                      onClick={() => openDetail(item)}
                      style={{
                        cursor: 'pointer',
                        backgroundColor: isSelected ? '#eff6ff' : undefined,
                      }}
                    >
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.taskName}</div>
                        {item.estimatedCost != null && item.estimatedCost > 0 && (
                          <div style={{ fontSize: 12, color: '#0f766e', fontWeight: 600, marginTop: 2 }}>
                            {formatVnd(item.estimatedCost)}
                            {item.durationHours ? ` · ${item.durationHours} giờ` : ''}
                          </div>
                        )}
                      </td>
                      <td>
                        <div>{item.patientName}</div>
                        <div style={{ fontSize: 12, color: '#64748b' }}>{item.patientCode}</div>
                      </td>
                      <td>{formatRange(item.preferredStart, item.preferredEnd)}</td>
                      <td>
                        <div>{item.assignedCaregiverName ?? '—'}</div>
                        {item.assignedCaregiverPhone && (
                          <div style={{ fontSize: 12, color: '#64748b' }}>{item.assignedCaregiverPhone}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: 4, alignItems: 'flex-start' }}>
                          <Chip tone={meta.tone}>{meta.label}</Chip>
                          {item.isLate && (
                            <Chip tone="red">Đến muộn (+{item.lateMinutes ?? 15}p)</Chip>
                          )}
                          {item.customerFeedbackType && (
                            <Chip tone={item.customerFeedbackType === 'SATISFIED' ? 'green' : 'red'}>
                              Phản hồi: {feedbackLabel(item.customerFeedbackType)}
                            </Chip>
                          )}
                        </div>
                      </td>
                    </tr>
                  )
                })}
              {!loading && shownItems.length === 0 && (
                <tr>
                  <td colSpan={5} className="st-empty">
                    Không có công việc chăm sóc nào phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <Pagination
            page={safePage}
            pageCount={pageCount}
            total={shownItems.length}
            pageSize={PAGE_SIZE}
            onChange={setPage}
          />
        </div>

        {selected && (
          <div className="st-card st-panel" style={{ gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 style={{ margin: 0 }}>Chi tiết công việc #{selected.id}</h3>
              <button type="button" className="st-link" onClick={() => setSelected(null)}>
                Đóng
              </button>
            </div>

            {detailLoading ? (
              <div>{t('common.loading')}</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14 }}>
                <div>
                  <strong>Dịch vụ:</strong> {selected.taskName}
                </div>
                {selected.estimatedCost != null && selected.estimatedCost > 0 && (
                  <div>
                    <strong>Tạm tính:</strong>{' '}
                    <span style={{ color: '#0f766e', fontWeight: 700 }}>
                      {formatVnd(selected.estimatedCost)}
                    </span>
                    {selected.hourlyRateTotal && selected.durationHours
                      ? ` (${formatVnd(selected.hourlyRateTotal)}/giờ × ${selected.durationHours} giờ)`
                      : ''}
                  </div>
                )}
                <div>
                  <strong>Người cao tuổi:</strong> {selected.patientName} ({selected.patientCode})
                  {selected.patientPhone && (
                    <span style={{ marginLeft: 6, color: '#1d4ed8', fontWeight: 600 }}>
                      · <a href={`tel:${selected.patientPhone}`}>{selected.patientPhone}</a>
                    </span>
                  )}
                </div>
                <div>
                  <strong>Người chăm sóc:</strong> {selected.assignedCaregiverName ?? '—'}
                  {selected.assignedCaregiverPhone && (
                    <span style={{ marginLeft: 6, color: '#1d4ed8', fontWeight: 600 }}>
                      · <a href={`tel:${selected.assignedCaregiverPhone}`}>{selected.assignedCaregiverPhone}</a>
                    </span>
                  )}
                </div>
                {(selected.familyContacts?.length ?? 0) > 0 && (
                  <div>
                    <strong>Người thân liên kết:</strong>{' '}
                    {selected.familyContacts!
                      .map((fm) => `${fm.name} (${fm.roleLabel}${fm.phone ? ` · ${fm.phone}` : ''})`)
                      .join(', ')}
                  </div>
                )}

                {selected.customerFeedbackType && (
                  <div
                    style={{
                      backgroundColor:
                        selected.customerFeedbackType === 'SATISFIED' ? '#f0fdf4' : '#fef2f2',
                      border: `1px solid ${
                        selected.customerFeedbackType === 'SATISFIED' ? '#bbf7d0' : '#fecaca'
                      }`,
                      borderRadius: 10,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        color:
                          selected.customerFeedbackType === 'SATISFIED' ? '#166534' : '#991b1b',
                      }}
                    >
                      Phản hồi từ khách hàng: {feedbackLabel(selected.customerFeedbackType)}
                    </div>
                    {selected.customerFeedbackAt && (
                      <div style={{ fontSize: 12, color: '#64748b' }}>
                        Gửi lúc {formatDateTime(selected.customerFeedbackAt)}
                      </div>
                    )}
                    {selected.customerFeedbackMessage && (
                      <div style={{ fontSize: 13, color: '#0f172a', marginTop: 2 }}>
                        {selected.customerFeedbackMessage}
                      </div>
                    )}
                  </div>
                )}

                {selected.status === 'Assigned' && !selected.checkInTime && (
                  <div
                    style={{
                      backgroundColor: selected.isLate ? '#fef2f2' : '#f8fafc',
                      border: `1px solid ${selected.isLate ? '#fecaca' : '#e2e8f0'}`,
                      borderRadius: 10,
                      padding: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 8,
                    }}
                  >
                    <div
                      style={{
                        fontWeight: 700,
                        color: selected.isLate ? '#991b1b' : '#0f172a',
                      }}
                    >
                      {selected.isLate
                        ? `Cảnh báo: Người chăm sóc đến muộn (+${selected.lateMinutes ?? 15} phút)`
                        : 'Báo đến muộn cho người cao tuổi & gia đình'}
                    </div>
                    {selected.lateNotifiedAt && (
                      <div style={{ fontSize: 12, color: '#15803d', fontWeight: 600 }}>
                        Đã gửi thông báo đến muộn lúc {formatDateTime(selected.lateNotifiedAt)}
                      </div>
                    )}
                    <div className="st-field">
                      <label htmlFor="late-eta" style={{ fontSize: 12 }}>
                        Dự kiến trễ thêm (phút)
                      </label>
                      <input
                        id="late-eta"
                        type="text"
                        inputMode="numeric"
                        className="st-input"
                        value={lateEta}
                        onChange={(e) => setLateEta(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
                        placeholder="Ví dụ: 15"
                      />
                    </div>
                    <div className="st-field">
                      <label htmlFor="late-note" style={{ fontSize: 12 }}>
                        Lý do / Lời nhắn cho gia đình (tùy chọn)
                      </label>
                      <input
                        id="late-note"
                        className="st-input"
                        value={lateNote}
                        onChange={(e) => setLateNote(e.target.value)}
                        placeholder="Ví dụ: Đang kẹt xe, sẽ có mặt trong ít phút..."
                        maxLength={500}
                      />
                    </div>
                    {lateMsg && (
                      <div className={`st-msg ${lateMsg.ok ? 'st-msg--ok' : 'st-msg--err'}`}>
                        {lateMsg.text}
                      </div>
                    )}
                    <button
                      type="button"
                      className="st-btn st-btn--block"
                      disabled={notifyingLate}
                      onClick={() => void handleNotifyLate()}
                      style={
                        selected.isLate
                          ? { backgroundColor: '#dc2626', borderColor: '#dc2626' }
                          : undefined
                      }
                    >
                      {notifyingLate
                        ? 'Đang gửi thông báo...'
                        : 'Báo đến muộn cho bệnh nhân & người nhà'}
                    </button>
                  </div>
                )}
                <div>
                  <strong>Khung giờ:</strong> {formatRange(selected.preferredStart, selected.preferredEnd)}
                </div>
                <div>
                  <strong>Ghi chú yêu cầu:</strong> {selected.requestNote || 'Không có'}
                </div>
                <hr style={{ border: 0, borderTop: '1px solid #e2e8f0', width: '100%' }} />
                <div>
                  <strong>Check-in:</strong> {formatDateTime(selected.checkInTime)}
                </div>
                <div>
                  <strong>Check-out:</strong> {formatDateTime(selected.checkOutTime)}
                </div>
                <div>
                  <strong>Kết quả thực hiện:</strong> {selected.taskResult || 'Chưa có'}
                </div>
                <div>
                  <strong>Quan sát:</strong> {selected.observations || 'Không có'}
                </div>
                <div>
                  <strong>Chỉ số đo thêm:</strong> {selected.optionalMeasurements || 'Không có'}
                </div>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  )
}

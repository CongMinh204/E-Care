import { useCallback, useEffect, useState } from 'react'
import {
  getStaffCaregiverTaskDetail,
  listStaffCaregiverTasks,
  type CareTaskStatus,
  type StaffCareTaskDetail,
  type StaffCareTaskItem,
  type StaffCareTaskListResponse,
} from '../api/staff/caregiverTasks'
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

/** ST_CongViec — Staff caregiver tasks monitoring (UC-34, read-only). */
export default function CaregiverTasksPage() {
  const { t } = useI18n()
  const [status, setStatus] = useState('')
  const [search, setSearch] = useState('')
  const [debouncedSearch, setDebouncedSearch] = useState('')
  const [data, setData] = useState<StaffCareTaskListResponse | null>(null)
  const [loading, setLoading] = useState(true)
  const [errMsg, setErrMsg] = useState<string | null>(null)

  const [selected, setSelected] = useState<StaffCareTaskDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)

  useEffect(() => {
    const timer = setTimeout(() => setDebouncedSearch(search), 300)
    return () => clearTimeout(timer)
  }, [search])

  const loadList = useCallback(async () => {
    setLoading(true)
    setErrMsg(null)
    try {
      const res = await listStaffCaregiverTasks({ status, search: debouncedSearch })
      setData(res)
    } catch (err) {
      setErrMsg(errorMessage(t, err))
    } finally {
      setLoading(false)
    }
  }, [status, debouncedSearch, t])

  useEffect(() => {
    void loadList()
  }, [loadList])

  const openDetail = async (item: StaffCareTaskItem) => {
    setDetailLoading(true)
    try {
      const detail = await getStaffCaregiverTaskDetail(item.id)
      setSelected(detail)
    } catch (err) {
      setErrMsg(errorMessage(t, err))
    } finally {
      setDetailLoading(false)
    }
  }

  return (
    <div className="st-page">
      {/* 3 clickable KPI cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
          gap: 14,
        }}
      >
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
            {data?.assignedCount ?? 0}
          </div>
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
            {data?.inProgressCount ?? 0}
          </div>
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
          <div style={{ fontSize: 13, color: '#64748b', fontWeight: 600 }}>Hoàn thành hôm nay</div>
          <div style={{ fontSize: 28, fontWeight: 800, color: '#15803d', marginTop: 4 }}>
            {data?.completedTodayCount ?? 0}
          </div>
        </button>
      </div>

      {/* Filter tabs, search & refresh */}
      <div className="st-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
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
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', marginLeft: 'auto' }}>
          <label className="st-search">
            <IconSearch />
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Tìm dịch vụ, bệnh nhân, người chăm sóc..."
            />
          </label>
          <button
            type="button"
            className="st-btn st-btn--ghost"
            disabled={loading}
            onClick={() => void loadList()}
          >
            {loading ? 'Đang tải...' : 'Làm mới'}
          </button>
        </div>
      </div>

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
                (data?.items ?? []).map((item) => {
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
                      <td>{item.assignedCaregiverName ?? '—'}</td>
                      <td>
                        <Chip tone={meta.tone}>{meta.label}</Chip>
                      </td>
                    </tr>
                  )
                })}
              {!loading && (data?.items.length ?? 0) === 0 && (
                <tr>
                  <td colSpan={5} className="st-empty">
                    Không có công việc chăm sóc nào phù hợp.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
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
                </div>
                <div>
                  <strong>Người chăm sóc:</strong> {selected.assignedCaregiverName ?? '—'}
                </div>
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

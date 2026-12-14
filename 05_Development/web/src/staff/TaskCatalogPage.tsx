import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import {
  createTaskCatalogItem,
  deleteTaskCatalogItem,
  listTaskCatalog,
  updateTaskCatalogItem,
  type CaregiverTaskTypeItem,
} from '../api/staff/taskCatalog'
import { errorMessage, useI18n } from '../i18n/context'
import { PAGE_SIZE, Pagination } from '../components/Pagination'
import { Chip, IconCheck, IconSearch } from './StaffUi'

const MIN_RATE = 10_000
const MAX_RATE = 5_000_000
const MIN_DURATION = 15
const MAX_DURATION = 720
const MAX_DESCRIPTION_LEN = 1000

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`
}

function normalizeName(raw: string): string {
  return raw.trim().replace(/\s+/g, ' ')
}

function formatDurationPreview(minutes: number): string {
  if (!Number.isFinite(minutes) || minutes <= 0) return ''
  const h = Math.floor(minutes / 60)
  const m = minutes % 60
  if (h === 0) return `${m} phút`
  if (m === 0) return `${h} giờ`
  return `${h} giờ ${m} phút`
}

/** ST_DMDichVu — Staff caregiver service catalog (UC-54, hourly pricing, CRUD + strict validation). */
export default function TaskCatalogPage() {
  const { t } = useI18n()
  const [list, setList] = useState<CaregiverTaskTypeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [page, setPage] = useState(0)
  const [editing, setEditing] = useState<CaregiverTaskTypeItem | null>(null)
  const [taskName, setTaskName] = useState('')
  const [hourlyRate, setHourlyRate] = useState('100000')
  const [durationMin, setDurationMin] = useState('60')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)
  const [deletingId, setDeletingId] = useState<number | null>(null)
  const [pendingDelete, setPendingDelete] = useState<CaregiverTaskTypeItem | null>(null)
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const nameRef = useRef<HTMLInputElement>(null)

  const reload = async () => {
    const data = await listTaskCatalog()
    setList(data)
  }

  useEffect(() => {
    let alive = true
    listTaskCatalog()
      .then((data) => {
        if (alive) setList(data)
      })
      .catch((err) => {
        if (alive) setMsg({ ok: false, text: errorMessage(t, err) })
      })
      .finally(() => {
        if (alive) setLoading(false)
      })
    return () => {
      alive = false
    }
  }, [t])

  const shown = useMemo(() => {
    const q = query.trim().toLowerCase()
    return list.filter((item) => {
      if (statusFilter === 'active' && !item.isActive) return false
      if (statusFilter === 'inactive' && item.isActive) return false
      if (!q) return true
      return (
        item.taskName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q)
      )
    })
  }, [list, query, statusFilter])

  useEffect(() => {
    setPage(0)
  }, [query, statusFilter])

  const pageCount = Math.max(1, Math.ceil(shown.length / PAGE_SIZE))
  const safePage = Math.min(page, pageCount - 1)
  const pagedShown = useMemo(
    () => shown.slice(safePage * PAGE_SIZE, (safePage + 1) * PAGE_SIZE),
    [shown, safePage],
  )

  const resetForm = (clearMsg = true) => {
    setEditing(null)
    setTaskName('')
    setHourlyRate('100000')
    setDurationMin('60')
    setDescription('')
    setIsActive(true)
    if (clearMsg) setMsg(null)
  }

  const startAdd = () => {
    resetForm(true)
    nameRef.current?.focus()
  }

  const startEdit = (item: CaregiverTaskTypeItem) => {
    setEditing(item)
    setTaskName(item.taskName)
    setHourlyRate(String(item.hourlyRate ?? 100000))
    setDurationMin(String(item.estimatedDurationMin))
    setDescription(item.description ?? '')
    setIsActive(item.isActive)
    setMsg(null)
    nameRef.current?.focus()
  }

  const resolveErrorText = (err: unknown): string => {
    if (err instanceof ApiError && err.code === 'VALIDATION_ERROR' && err.serverMessage) {
      return err.serverMessage
    }
    return errorMessage(t, err)
  }

  const handleDelete = (item: CaregiverTaskTypeItem) => {
    setPendingDelete(item)
  }

  const confirmDelete = async () => {
    if (!pendingDelete) return
    const item = pendingDelete
    setDeletingId(item.id)
    setMsg(null)
    try {
      await deleteTaskCatalogItem(item.id)
      if (editing?.id === item.id) {
        resetForm(false)
      }
      setPendingDelete(null)
      await reload()
      setMsg({ ok: true, text: `Đã xóa dịch vụ "${item.taskName}" (${item.code}).` })
    } catch (err) {
      setPendingDelete(null)
      setMsg({ ok: false, text: resolveErrorText(err) })
    } finally {
      setDeletingId(null)
    }
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const cleanName = normalizeName(taskName)
    const cleanDesc = description.trim()
    const parsedRate = /^\d+$/.test(hourlyRate.trim()) ? Number.parseInt(hourlyRate.trim(), 10) : Number.NaN
    const parsedDuration = /^\d+$/.test(durationMin.trim()) ? Number.parseInt(durationMin.trim(), 10) : Number.NaN

    if (!cleanName) {
      setMsg({ ok: false, text: 'Vui lòng nhập tên dịch vụ.' })
      return
    }
    if (cleanName.length < 2 || cleanName.length > 200) {
      setMsg({ ok: false, text: 'Tên dịch vụ phải từ 2 đến 200 ký tự.' })
      return
    }
    const lowerName = cleanName.toLowerCase()
    const isDuplicate = list.some(
      (item) => item.id !== editing?.id && normalizeName(item.taskName).toLowerCase() === lowerName,
    )
    if (isDuplicate) {
      setMsg({ ok: false, text: `Dịch vụ "${cleanName}" đã tồn tại` })
      return
    }
    if (!Number.isFinite(parsedRate) || parsedRate < MIN_RATE || parsedRate > MAX_RATE) {
      setMsg({ ok: false, text: 'Đơn giá theo giờ phải là số nguyên từ 10.000đ đến 5.000.000đ.' })
      return
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration < MIN_DURATION || parsedDuration > MAX_DURATION) {
      setMsg({ ok: false, text: 'Thời lượng gợi ý phải là số nguyên từ 15 đến 720 phút (12 giờ).' })
      return
    }
    if (cleanDesc.length > MAX_DESCRIPTION_LEN) {
      setMsg({ ok: false, text: 'Mô tả dịch vụ tối đa 1.000 ký tự.' })
      return
    }

    setSaving(true)
    setMsg(null)
    try {
      const payload = {
        taskName: cleanName,
        description: cleanDesc || null,
        estimatedDurationMin: parsedDuration,
        hourlyRate: parsedRate,
      }
      if (editing) {
        await updateTaskCatalogItem(editing.id, { ...payload, isActive })
        setMsg({ ok: true, text: `Đã cập nhật dịch vụ ${editing.code}.` })
      } else {
        await createTaskCatalogItem(payload)
        setMsg({ ok: true, text: 'Đã thêm dịch vụ mới vào danh mục.' })
      }
      await reload()
      resetForm(false)
    } catch (err) {
      setMsg({ ok: false, text: resolveErrorText(err) })
    } finally {
      setSaving(false)
    }
  }

  const parsedRatePreview = /^\d+$/.test(hourlyRate.trim()) ? Number.parseInt(hourlyRate.trim(), 10) : 0
  const parsedDurationPreview = /^\d+$/.test(durationMin.trim()) ? Number.parseInt(durationMin.trim(), 10) : 0

  return (
    <div className="st-page">
      <div className="st-toolbar" style={{ flexWrap: 'wrap', gap: 10 }}>
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {(
            [
              { key: 'all', label: `Tất cả (${list.length})` },
              { key: 'active', label: 'Đang dùng' },
              { key: 'inactive', label: 'Ngừng dùng' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              type="button"
              className={statusFilter === tab.key ? 'st-btn' : 'st-btn st-btn--ghost'}
              onClick={() => setStatusFilter(tab.key)}
            >
              {tab.label}
            </button>
          ))}
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', marginLeft: 'auto' }}>
          <label className="st-search">
            <IconSearch />
            <input
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Tìm trong danh mục"
            />
          </label>
        </div>
      </div>

      <div className="st-split">
        <div className="st-card st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Dịch vụ</th>
                <th>Đơn giá / giờ</th>
                <th>Thời lượng</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {loading && (
                <tr>
                  <td colSpan={6} className="st-empty">
                    {t('common.loading')}
                  </td>
                </tr>
              )}
              {!loading &&
                pagedShown.map((item) => {
                  const isBeingEdited = editing?.id === item.id
                  const isDeleting = deletingId === item.id
                  return (
                    <tr
                      key={item.id}
                      style={{ backgroundColor: isBeingEdited ? '#eff6ff' : undefined }}
                    >
                      <td>{item.code}</td>
                      <td>
                        <div style={{ fontWeight: 600 }}>{item.taskName}</div>
                        {item.description && (
                          <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                            {item.description}
                          </div>
                        )}
                      </td>
                      <td style={{ fontWeight: 700, color: '#0f766e', whiteSpace: 'nowrap' }}>
                        {formatVnd(item.hourlyRate ?? 100000)}/giờ
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>{item.estimatedDurationMin} phút</td>
                      <td>
                        <Chip tone={item.isActive ? 'green' : 'grey'}>
                          {item.isActive ? 'Đang dùng' : 'Ngừng dùng'}
                        </Chip>
                      </td>
                      <td style={{ whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                          <button type="button" className="st-link" onClick={() => startEdit(item)}>
                            {isBeingEdited ? 'Đang sửa' : 'Sửa'}
                          </button>
                          <button
                            type="button"
                            className="st-link"
                            style={{ color: '#dc2626' }}
                            disabled={isDeleting}
                            onClick={() => handleDelete(item)}
                          >
                            {isDeleting ? 'Đang xóa...' : 'Xóa'}
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              {!loading && shown.length === 0 && (
                <tr>
                  <td colSpan={6} className="st-empty">
                    Không tìm thấy dịch vụ nào trong danh mục.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
          <Pagination
            page={safePage}
            pageCount={pageCount}
            total={shown.length}
            pageSize={PAGE_SIZE}
            onChange={setPage}
          />
        </div>

        <form className="st-card st-panel" onSubmit={submit} noValidate>
          <h3>{editing ? `Sửa dịch vụ ${editing.code}` : 'Thêm dịch vụ'}</h3>

          <div className="st-field">
            <label htmlFor="task-name">
              Tên dịch vụ <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="task-name"
              ref={nameRef}
              className="st-input"
              value={taskName}
              onChange={(e) => setTaskName(e.target.value)}
              placeholder="Ví dụ: Hỗ trợ vệ sinh cá nhân"
              maxLength={200}
            />
          </div>

          <div className="st-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="task-rate">
                Đơn giá (VNĐ / giờ) <span style={{ color: '#dc2626' }}>*</span>
              </label>
              {parsedRatePreview > 0 && (
                <span style={{ fontSize: 12, color: '#0f766e', fontWeight: 700 }}>
                  {formatVnd(parsedRatePreview)}/giờ
                </span>
              )}
            </div>
            <input
              id="task-rate"
              type="text"
              inputMode="numeric"
              className="st-input"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value.replace(/[^0-9]/g, '').slice(0, 7))}
              placeholder="Ví dụ: 120000"
            />
            <div style={{ fontSize: 12, color: '#64748b' }}>Từ 10.000đ đến 5.000.000đ / giờ</div>
          </div>

          <div className="st-field">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <label htmlFor="task-duration">
                Thời lượng gợi ý (phút) <span style={{ color: '#dc2626' }}>*</span>
              </label>
              {parsedDurationPreview > 0 && (
                <span style={{ fontSize: 12, color: '#475569', fontWeight: 600 }}>
                  {formatDurationPreview(parsedDurationPreview)}
                </span>
              )}
            </div>
            <input
              id="task-duration"
              type="text"
              inputMode="numeric"
              className="st-input"
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value.replace(/[^0-9]/g, '').slice(0, 3))}
              placeholder="Ví dụ: 60"
            />
            <div style={{ fontSize: 12, color: '#64748b' }}>Từ 15 đến 720 phút (12 giờ)</div>
          </div>

          <div className="st-field">
            <label htmlFor="task-desc">Mô tả</label>
            <textarea
              id="task-desc"
              className="st-input st-textarea"
              rows={3}
              maxLength={MAX_DESCRIPTION_LEN}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Mô tả chi tiết nội dung dịch vụ (tùy chọn)"
            />
          </div>

          {editing && (
            <div className="st-field">
              <label htmlFor="task-active">Trạng thái</label>
              <select
                id="task-active"
                className="st-input"
                value={isActive ? '1' : '0'}
                onChange={(e) => setIsActive(e.target.value === '1')}
              >
                <option value="1">Đang dùng</option>
                <option value="0">Ngừng dùng</option>
              </select>
            </div>
          )}

          {msg && (
            <div className={`st-msg ${msg.ok ? 'st-msg--ok' : 'st-msg--err'}`}>{msg.text}</div>
          )}

          <button type="submit" className="st-btn st-btn--block" disabled={saving}>
            <IconCheck size={18} /> {saving ? 'Đang lưu...' : 'Lưu'}
          </button>

          {editing && (
            <button
              type="button"
              className="st-btn st-btn--ghost st-btn--block"
              onClick={startAdd}
            >
              Hủy sửa
            </button>
          )}
        </form>
      </div>

      {/* Centered delete confirmation modal matching E-Care design system */}
      {pendingDelete && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => {
            if (deletingId === null) setPendingDelete(null)
          }}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
            zIndex: 1000,
          }}
        >
          <div
            className="st-card"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 440,
              padding: 24,
              borderRadius: 16,
              boxShadow: '0 20px 45px rgba(15, 23, 42, 0.22)',
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 38,
                  height: 38,
                  borderRadius: 10,
                  backgroundColor: '#fef2f2',
                  color: '#dc2626',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: 18,
                  fontWeight: 800,
                  flexShrink: 0,
                }}
              >
                !
              </div>
              <h3 style={{ margin: 0, fontSize: 18, color: '#0f172a' }}>Xác nhận xóa dịch vụ</h3>
            </div>

            <div style={{ fontSize: 14, color: '#334155', lineHeight: 1.6 }}>
              Bạn có chắc muốn xóa dịch vụ{' '}
              <strong>
                "{pendingDelete.taskName}" ({pendingDelete.code})
              </strong>{' '}
              khỏi danh mục?
            </div>

            <div
              style={{
                fontSize: 13,
                color: '#64748b',
                backgroundColor: '#f8fafc',
                border: '1px solid #e2e8f0',
                borderRadius: 10,
                padding: '10px 12px',
                lineHeight: 1.5,
              }}
            >
              Lưu ý: Dịch vụ đã từng có đơn đặt chăm sóc sẽ không thể xóa vĩnh viễn mà cần chuyển sang
              trạng thái <strong>Ngừng dùng</strong>.
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, marginTop: 4 }}>
              <button
                type="button"
                className="st-btn st-btn--ghost"
                disabled={deletingId !== null}
                onClick={() => setPendingDelete(null)}
              >
                Hủy
              </button>
              <button
                type="button"
                className="st-btn"
                disabled={deletingId !== null}
                onClick={() => void confirmDelete()}
                style={{ backgroundColor: '#dc2626', borderColor: '#dc2626' }}
              >
                {deletingId !== null ? 'Đang xóa...' : 'Xóa dịch vụ'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  )
}

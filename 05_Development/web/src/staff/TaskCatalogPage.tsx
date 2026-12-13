import { useEffect, useMemo, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import {
  createTaskCatalogItem,
  listTaskCatalog,
  updateTaskCatalogItem,
  type CaregiverTaskTypeItem,
} from '../api/staff/taskCatalog'
import { errorMessage, useI18n } from '../i18n/context'
import { Chip, IconCheck, IconPlus, IconSearch } from './StaffUi'

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`
}

/** ST_DMDichVu — Staff caregiver service catalog (UC-54, hourly pricing). */
export default function TaskCatalogPage() {
  const { t } = useI18n()
  const [list, setList] = useState<CaregiverTaskTypeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'inactive'>('all')
  const [editing, setEditing] = useState<CaregiverTaskTypeItem | null>(null)
  const [taskName, setTaskName] = useState('')
  const [hourlyRate, setHourlyRate] = useState('100000')
  const [durationMin, setDurationMin] = useState('60')
  const [description, setDescription] = useState('')
  const [isActive, setIsActive] = useState(true)
  const [saving, setSaving] = useState(false)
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

  const startAdd = () => {
    setEditing(null)
    setTaskName('')
    setHourlyRate('100000')
    setDurationMin('60')
    setDescription('')
    setIsActive(true)
    setMsg(null)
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

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = taskName.trim()
    const parsedRate = Number.parseInt(hourlyRate, 10)
    const parsedDuration = Number.parseInt(durationMin, 10)
    if (!trimmedName) {
      setMsg({ ok: false, text: 'Vui lòng nhập tên dịch vụ.' })
      return
    }
    if (!Number.isFinite(parsedRate) || parsedRate < 1000) {
      setMsg({ ok: false, text: 'Đơn giá theo giờ phải từ 1.000đ trở lên.' })
      return
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setMsg({ ok: false, text: 'Thời lượng gợi ý phải là số nguyên lớn hơn 0.' })
      return
    }

    setSaving(true)
    setMsg(null)
    try {
      const payload = {
        taskName: trimmedName,
        description: description.trim() || null,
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
      setEditing(null)
      setTaskName('')
      setHourlyRate('100000')
      setDurationMin('60')
      setDescription('')
      setIsActive(true)
    } catch (err) {
      setMsg({ ok: false, text: errorMessage(t, err) })
    } finally {
      setSaving(false)
    }
  }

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
          <button type="button" className="st-btn" onClick={startAdd}>
            <IconPlus /> Thêm mới
          </button>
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
                <th>Trạng thái</th>
                <th />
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
                shown.map((item) => {
                  const isBeingEdited = editing?.id === item.id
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
                      <td style={{ fontWeight: 700, color: '#0f766e' }}>
                        {formatVnd(item.hourlyRate ?? 100000)}/giờ
                      </td>
                      <td>
                        <Chip tone={item.isActive ? 'green' : 'grey'}>
                          {item.isActive ? 'Đang dùng' : 'Ngừng dùng'}
                        </Chip>
                      </td>
                      <td>
                        <button type="button" className="st-link" onClick={() => startEdit(item)}>
                          {isBeingEdited ? 'Đang sửa' : 'Sửa'}
                        </button>
                      </td>
                    </tr>
                  )
                })}
              {!loading && shown.length === 0 && (
                <tr>
                  <td colSpan={5} className="st-empty">
                    Không tìm thấy dịch vụ nào trong danh mục.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <form className="st-card st-panel" onSubmit={submit}>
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
            <label htmlFor="task-rate">
              Đơn giá (VNĐ / giờ) <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="task-rate"
              type="number"
              min={1000}
              step={10000}
              className="st-input"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              placeholder="Ví dụ: 120000"
            />
          </div>

          <div className="st-field">
            <label htmlFor="task-duration">
              Thời lượng gợi ý (phút) <span style={{ color: '#dc2626' }}>*</span>
            </label>
            <input
              id="task-duration"
              type="number"
              min={1}
              step={15}
              className="st-input"
              value={durationMin}
              onChange={(e) => setDurationMin(e.target.value)}
              placeholder="Ví dụ: 60"
            />
          </div>

          <div className="st-field">
            <label htmlFor="task-desc">Mô tả</label>
            <textarea
              id="task-desc"
              className="st-input"
              rows={3}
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
    </div>
  )
}

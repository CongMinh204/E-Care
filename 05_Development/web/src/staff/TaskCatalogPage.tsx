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

/** ST_DMDichVu — Staff caregiver service catalog (UC-54). */
export default function TaskCatalogPage() {
  const { t } = useI18n()
  const [list, setList] = useState<CaregiverTaskTypeItem[]>([])
  const [loading, setLoading] = useState(true)
  const [query, setQuery] = useState('')
  const [editing, setEditing] = useState<CaregiverTaskTypeItem | null>(null)
  const [taskName, setTaskName] = useState('')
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
    if (!q) return list
    return list.filter(
      (item) =>
        item.taskName.toLowerCase().includes(q) ||
        item.code.toLowerCase().includes(q) ||
        (item.description ?? '').toLowerCase().includes(q),
    )
  }, [list, query])

  const startAdd = () => {
    setEditing(null)
    setTaskName('')
    setDurationMin('60')
    setDescription('')
    setIsActive(true)
    setMsg(null)
    nameRef.current?.focus()
  }

  const startEdit = (item: CaregiverTaskTypeItem) => {
    setEditing(item)
    setTaskName(item.taskName)
    setDurationMin(String(item.estimatedDurationMin))
    setDescription(item.description ?? '')
    setIsActive(item.isActive)
    setMsg(null)
    nameRef.current?.focus()
  }

  const submit = async (e: FormEvent) => {
    e.preventDefault()
    const trimmedName = taskName.trim()
    const parsedDuration = Number.parseInt(durationMin, 10)
    if (!trimmedName) {
      setMsg({ ok: false, text: 'Vui lòng nhập tên dịch vụ.' })
      return
    }
    if (!Number.isFinite(parsedDuration) || parsedDuration <= 0) {
      setMsg({ ok: false, text: 'Thời lượng phải là số nguyên lớn hơn 0.' })
      return
    }

    setSaving(true)
    setMsg(null)
    try {
      const payload = {
        taskName: trimmedName,
        description: description.trim() || null,
        estimatedDurationMin: parsedDuration,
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
      <div className="st-toolbar">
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

      <div className="st-split">
        <div className="st-card st-table-wrap">
          <table className="st-table">
            <thead>
              <tr>
                <th>Mã</th>
                <th>Dịch vụ</th>
                <th>Thời lượng</th>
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
                shown.map((item) => (
                  <tr key={item.id}>
                    <td>{item.code}</td>
                    <td>
                      <div style={{ fontWeight: 600 }}>{item.taskName}</div>
                      {item.description && (
                        <div style={{ fontSize: 12, color: '#64748b', marginTop: 2 }}>
                          {item.description}
                        </div>
                      )}
                    </td>
                    <td>{item.estimatedDurationMin} phút</td>
                    <td>
                      <Chip tone={item.isActive ? 'green' : 'grey'}>
                        {item.isActive ? 'Đang dùng' : 'Ngừng dùng'}
                      </Chip>
                    </td>
                    <td>
                      <button type="button" className="st-link" onClick={() => startEdit(item)}>
                        Sửa
                      </button>
                    </td>
                  </tr>
                ))}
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
            <label htmlFor="task-name">Tên dịch vụ</label>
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
            <label htmlFor="task-duration">Thời lượng (phút)</label>
            <input
              id="task-duration"
              type="number"
              min={1}
              step={5}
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

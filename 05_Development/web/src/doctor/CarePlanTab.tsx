import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { createCarePlan, fetchCarePlans, updateCarePlan } from '../api/doctor/carePlan'
import { errorMessage, useI18n } from '../i18n/context'
import type { CarePlan } from '../types/clinical'
import { Chip, IconCheck } from './DoctorUi'

interface Props {
  patientId: string
}

/** Doctor care plan & personal thresholds tab (UC-16; right column reserved for M2 UC-17). */
export default function CarePlanTab({ patientId }: Props) {
  const { t } = useI18n()

  const [plans, setPlans] = useState<CarePlan[]>([])
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  const [editingId, setEditingId] = useState<number | null>(null)
  const [treatmentGoals, setTreatmentGoals] = useState('')
  const [dietExerciseNotes, setDietExerciseNotes] = useState('')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState('')
  const [status, setStatus] = useState<'Active' | 'Closed'>('Active')

  useEffect(() => {
    fetchCarePlans(patientId)
      .then((data) => {
        setPlans(data)
        setError('')
      })
      .catch((err) => {
        setError(errorMessage(t, err))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [patientId, t])

  function resetForm() {
    setEditingId(null)
    setTreatmentGoals('')
    setDietExerciseNotes('')
    setStartDate(new Date().toISOString().slice(0, 10))
    setEndDate('')
    setStatus('Active')
  }

  function startEdit(plan: CarePlan) {
    setEditingId(plan.carePlanId)
    setTreatmentGoals(plan.treatmentGoals ?? '')
    setDietExerciseNotes(plan.dietExerciseNotes ?? '')
    setStartDate(plan.startDate)
    setEndDate(plan.endDate ?? '')
    setStatus(plan.status === 'Closed' ? 'Closed' : 'Active')
    setError('')
    setSuccess('')
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (treatmentGoals.trim() === '' || startDate === '') return

    setSaving(true)
    setError('')
    setSuccess('')

    try {
      if (editingId === null) {
        const created = await createCarePlan(patientId, {
          treatmentGoals: treatmentGoals.trim(),
          dietExerciseNotes: dietExerciseNotes.trim() || null,
          startDate,
          endDate: endDate || null,
        })
        setPlans([created, ...plans])
        setSuccess('Đã lưu kế hoạch chăm sóc.')
      } else {
        const updated = await updateCarePlan(editingId, {
          treatmentGoals: treatmentGoals.trim(),
          dietExerciseNotes: dietExerciseNotes.trim() || null,
          startDate,
          endDate: endDate || null,
          status,
        })
        setPlans(plans.map((p) => (p.carePlanId === updated.carePlanId ? updated : p)))
        setSuccess('Đã cập nhật kế hoạch chăm sóc.')
      }
      resetForm()
    } catch (err) {
      setError(errorMessage(t, err))
    } finally {
      setSaving(false)
    }
  }

  async function handleClosePlan(plan: CarePlan) {
    setError('')
    setSuccess('')
    try {
      const updated = await updateCarePlan(plan.carePlanId, {
        treatmentGoals: plan.treatmentGoals ?? '',
        dietExerciseNotes: plan.dietExerciseNotes,
        startDate: plan.startDate,
        endDate: plan.endDate ?? new Date().toISOString().slice(0, 10),
        status: 'Closed',
      })
      setPlans(plans.map((p) => (p.carePlanId === updated.carePlanId ? updated : p)))
      setSuccess('Đã đóng kế hoạch chăm sóc.')
    } catch (err) {
      setError(errorMessage(t, err))
    }
  }

  if (loading) {
    return <div className="dr-card dr-section">Đang tải kế hoạch chăm sóc...</div>
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div className="dr-card dr-section dr-msg dr-msg--err">{error}</div>}
      {success && <div className="dr-card dr-section dr-msg dr-msg--ok">{success}</div>}

      <div className="dr-cols">
        {/* Left column: Care Plan form (M4) */}
        <form className="dr-card dr-section" onSubmit={handleSubmit}>
          <h3>{editingId === null ? 'Kế hoạch chăm sóc' : `Sửa kế hoạch #${editingId}`}</h3>

          <div className="dr-field">
            <label className="dr-label" htmlFor="cp-goals">Mục tiêu điều trị</label>
            <textarea id="cp-goals" className="dr-textarea" style={{ minHeight: 80 }}
              value={treatmentGoals} onChange={(e) => setTreatmentGoals(e.target.value)}
              placeholder="Ổn định huyết áp dưới 140/90" required />
          </div>

          <div className="dr-field">
            <label className="dr-label" htmlFor="cp-notes">Ghi chú ăn uống và vận động</label>
            <textarea id="cp-notes" className="dr-textarea" style={{ minHeight: 80 }}
              value={dietExerciseNotes} onChange={(e) => setDietExerciseNotes(e.target.value)}
              placeholder="Hạn chế muối và đường, đi bộ nhẹ 30 phút mỗi ngày" />
          </div>

          <div className="dr-form-grid">
            <div className="dr-field">
              <label className="dr-label" htmlFor="cp-start">Bắt đầu</label>
              <input id="cp-start" type="date" className="dr-input" value={startDate}
                onChange={(e) => setStartDate(e.target.value)} required />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="cp-end">Kết thúc</label>
              <input id="cp-end" type="date" className="dr-input" value={endDate}
                onChange={(e) => setEndDate(e.target.value)} />
            </div>
          </div>

          {editingId !== null && (
            <div className="dr-field">
              <label className="dr-label" htmlFor="cp-status">Trạng thái</label>
              <select id="cp-status" className="dr-input" value={status}
                onChange={(e) => setStatus(e.target.value as 'Active' | 'Closed')}>
                <option value="Active">Đang áp dụng</option>
                <option value="Closed">Đã đóng</option>
              </select>
            </div>
          )}

          <button type="submit" className="dr-btn dr-btn--block" disabled={saving || treatmentGoals.trim() === ''}>
            <IconCheck size={16} /> {saving ? 'Đang lưu...' : 'Lưu kế hoạch'}
          </button>
          {editingId !== null && (
            <button type="button" className="dr-btn dr-btn--soft dr-btn--block" onClick={resetForm}>
              Hủy sửa
            </button>
          )}
        </form>

        {/* Right column: Reserved slot for M2 Personal Alert Thresholds (UC-17) */}
        <div className="dr-card dr-section">
          <div className="dr-section__head">
            <h3>Ngưỡng cảnh báo riêng</h3>
            <Chip tone="grey">Phần của M2 (UC-17)</Chip>
          </div>
          <p className="dr-detail__meta">
            Ngưỡng riêng ghi đè ngưỡng mặc định của hệ thống cho bệnh nhân này. Khu vực này để module M2 gắn bảng cấu hình ngưỡng nhịp tim, SpO2, huyết áp và nhiệt độ.
          </p>
        </div>
      </div>

      {/* Care plans history list */}
      <div className="dr-card dr-section">
        <h3>Danh sách kế hoạch chăm sóc</h3>
        <div className="dr-table-wrap">
          <table className="dr-table">
            <thead>
              <tr>
                <th>Mục tiêu điều trị</th>
                <th>Ăn uống và vận động</th>
                <th>Thời gian</th>
                <th>Trạng thái</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {plans.map((p) => (
                <tr key={p.carePlanId}>
                  <td><strong>{p.treatmentGoals ?? '-'}</strong></td>
                  <td>{p.dietExerciseNotes ?? '-'}</td>
                  <td>{p.startDate}{p.endDate ? ` → ${p.endDate}` : ''}</td>
                  <td>
                    <Chip tone={p.status === 'Active' ? 'green' : 'grey'}>
                      {p.status === 'Active' ? 'Đang áp dụng' : 'Đã đóng'}
                    </Chip>
                  </td>
                  <td>
                    <div className="dr-actions">
                      <button type="button" className="dr-btn dr-btn--soft" onClick={() => startEdit(p)}>
                        Sửa
                      </button>
                      {p.status === 'Active' && (
                        <button type="button" className="dr-btn dr-btn--danger" onClick={() => handleClosePlan(p)}>
                          Đóng
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              ))}
              {plans.length === 0 && (
                <tr><td colSpan={5} className="dr-empty">Chưa có kế hoạch chăm sóc nào.</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  )
}

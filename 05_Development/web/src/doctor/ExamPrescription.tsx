import { useEffect, useState } from 'react'
import { fetchPrescribingContext } from '../api/doctor/appointments'
import type { PrescribingContext, PrescribedMedicine } from '../types/appointment'
import { MedicineSearchInput } from './MedicineSearchInput'

/**
 * Prescription written in the exam note (UC-18 inside UC-26). The rows stay in the browser until the doctor
 * completes the visit; the prescription is then created together with the result.
 */

/** Thông tư 26/2025/TT-BYT: at most 30 days per medicine, up to 90 days for listed chronic diseases. */
export const MAX_DAYS = 90
const NORMAL_DAYS = 30

/** One medicine row being written. Numbers stay as text while typing. */
export interface MedicineDraft {
  key: string
  /** Medicine chosen from the catalog; null until the doctor picks one. */
  medicineId: number | null
  medicineName: string
  dosage: string
  unit: string
  frequencyPerDay: number
  scheduleTimes: string
  durationDays: string
  instructions: string
}

/** Usual intake times for 1 to 4 times a day; the doctor can still change them. */
const DEFAULT_TIMES: Record<number, string> = {
  1: '08:00',
  2: '08:00, 20:00',
  3: '07:00, 12:00, 19:00',
  4: '07:00, 11:00, 15:00, 19:00',
}

let counter = 0
const newKey = () => `rx-${Date.now()}-${counter++}`

export function emptyMedicine(): MedicineDraft {
  return {
    key: newKey(),
    medicineId: null,
    medicineName: '',
    dosage: '',
    unit: '',
    frequencyPerDay: 1,
    scheduleTimes: DEFAULT_TIMES[1],
    durationDays: String(NORMAL_DAYS),
    instructions: '',
  }
}

function fromPrescribed(m: PrescribedMedicine): MedicineDraft {
  return {
    key: newKey(),
    medicineId: m.medicineId,
    medicineName: m.medicineName,
    dosage: m.dosage,
    unit: m.unit,
    frequencyPerDay: m.frequencyPerDay,
    scheduleTimes: m.scheduleTimes.split(',').join(', '),
    durationDays: String(m.durationDays),
    instructions: m.instructions ?? '',
  }
}

// --- Draft kept in the browser until the visit is completed (the database has no draft prescription) ---

const storageKey = (appointmentId: number) => `ecare.examRx.${appointmentId}`

export function loadDraft(appointmentId: number): MedicineDraft[] {
  try {
    const raw = localStorage.getItem(storageKey(appointmentId))
    // Drafts written before the catalog existed have no medicineId: the doctor picks the medicine again.
    return raw ? (JSON.parse(raw) as MedicineDraft[]).map((m) => ({ ...m, medicineId: m.medicineId ?? null })) : []
  } catch {
    return []
  }
}

export function saveDraft(appointmentId: number, medicines: MedicineDraft[]) {
  if (medicines.length === 0) localStorage.removeItem(storageKey(appointmentId))
  else localStorage.setItem(storageKey(appointmentId), JSON.stringify(medicines))
}

export function clearDraft(appointmentId: number) {
  localStorage.removeItem(storageKey(appointmentId))
}

/** First problem of the rows, as a text key; null when they can be sent. */
export function medicineProblem(medicines: MedicineDraft[]): string | null {
  const seen = new Set<number>()
  for (const m of medicines) {
    if (m.medicineId === null) return 'Hãy chọn thuốc từ danh sách gợi ý của danh mục.'
    if (seen.has(m.medicineId)) return 'Một thuốc bị kê hai lần trong cùng đơn.'
    seen.add(m.medicineId)
    if (!m.dosage.trim() || !/\p{L}/u.test(m.unit)) return 'Mỗi thuốc cần tên, liều và đơn vị.'
    if (!/\p{L}/u.test(m.instructions)) return 'Mỗi thuốc cần ghi cách dùng.'
    const days = Number(m.durationDays)
    if (!Number.isInteger(days) || days < 1) return 'Số ngày dùng thuốc phải là số nguyên từ 1.'
    if (days > MAX_DAYS) return 'Mỗi thuốc chỉ được kê tối đa 90 ngày.'
    const times = m.scheduleTimes.split(',').map((s) => s.trim()).filter(Boolean)
    if (times.length !== m.frequencyPerDay || times.some((s) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(s))) {
      return 'Giờ uống phải đúng dạng HH:mm, cách nhau dấu phẩy, và đủ số lần/ngày.'
    }
  }
  return null
}

export function toRequest(m: MedicineDraft) {
  return {
    medicineId: m.medicineId as number,
    medicineName: m.medicineName.trim(),
    dosage: m.dosage.trim(),
    unit: m.unit.trim(),
    frequencyPerDay: m.frequencyPerDay,
    scheduleTimes: m.scheduleTimes,
    durationDays: Number(m.durationDays),
    instructions: m.instructions.trim(),
  }
}

interface EditorProps {
  appointmentId: number
  medicines: MedicineDraft[]
  onChange: (medicines: MedicineDraft[]) => void
  disabled: boolean
}

/** The "Prescription" part of the plan (P) in the exam note. */
export function PrescriptionEditor({ appointmentId, medicines, onChange, disabled }: EditorProps) {
  const [context, setContext] = useState<{ id: number; data: PrescribingContext | null } | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchPrescribingContext(appointmentId)
      .then((data) => !cancelled && setContext({ id: appointmentId, data }))
      .catch(() => !cancelled && setContext({ id: appointmentId, data: null }))
    return () => {
      cancelled = true
    }
  }, [appointmentId])

  const ctx = context?.id === appointmentId ? context.data : null
  const current = ctx?.currentMedicines ?? []

  const update = (key: string, patch: Partial<MedicineDraft>) =>
    onChange(medicines.map((m) => (m.key === key ? { ...m, ...patch } : m)))

  const copyCurrent = () => {
    const have = new Set(medicines.map((m) => m.medicineId).filter((id) => id !== null))
    onChange([...medicines, ...current.filter((m) => m.medicineId === null || !have.has(m.medicineId)).map(fromPrescribed)])
  }
  // Medicines that are already in an active prescription. The responsible doctor's new prescription replaces
  // it on completion; another doctor cannot change it, so the medicine is refused.
  const responsible = ctx?.responsibleDoctor ?? false
  const currentIds = new Set(current.map((m) => m.medicineId))
  const overlaps = medicines.some((m) => m.medicineId !== null && currentIds.has(m.medicineId))

  return (
    <div className="rx">
      <div className="rx-head">
        <span className="rx-title">Đơn thuốc</span>
        <div className="rx-head-actions">
          {responsible && current.length > 0 && (
            <button type="button" className="appt-action" disabled={disabled} onClick={copyCurrent}>
              {`Kê lại đơn đang dùng (${String(current.length)} thuốc)`}
            </button>
          )}
          <button
            type="button"
            className="appt-action primary"
            disabled={disabled}
            onClick={() => onChange([...medicines, emptyMedicine()])}
          >
            + Thêm thuốc
          </button>
        </div>
      </div>

      {ctx && (
        <div className={ctx.allergies ? 'rx-allergy' : 'rx-allergy none'}>
          {ctx.allergies ? `Dị ứng: ${ctx.allergies}` : 'Hồ sơ chưa ghi dị ứng.'}
        </div>
      )}

      {medicines.length === 0 && <div className="appt-muted">Chưa kê thuốc. Đơn được tạo khi bấm Hoàn tất khám.</div>}
      {overlaps && (
        <div className={responsible ? 'rx-warn' : 'rx-warn danger'}>
          {responsible ? 'Thuốc trùng với đơn đang dùng: đơn cũ sẽ được ngưng khi hoàn tất khám, đơn mới thay thế.' : 'Thuốc này đang có trong đơn còn hiệu lực. Chỉ bác sĩ phụ trách được sửa hoặc ngưng đơn đó; hãy bỏ thuốc này khỏi đơn.'}
        </div>
      )}

      {medicines.map((m, index) => {
        const days = Number(m.durationDays)
        return (
          <div key={m.key} className="rx-row">
            <div className="rx-row-head">
              <span className="rx-index">{index + 1}</span>
              <button
                type="button"
                className="rx-remove"
                aria-label="Xóa thuốc"
                title="Xóa thuốc"
                disabled={disabled}
                onClick={() => onChange(medicines.filter((x) => x.key !== m.key))}
              >
                ×
              </button>
            </div>
            <div className="rx-grid">
              <label className="rx-wide">
                Tên thuốc *
                <MedicineSearchInput
                  value={m}
                  disabled={disabled}
                  onPick={(option, text) =>
                    update(
                      m.key,
                      option
                        ? { medicineId: option.medicineId, medicineName: option.displayName, unit: m.unit || option.defaultUnit }
                        : { medicineId: null, medicineName: text },
                    )
                  }
                />
              </label>
              <label>
                Liều *
                <input
                  value={m.dosage}
                  maxLength={100}
                  placeholder="5"
                  onChange={(e) => update(m.key, { dosage: e.target.value })}
                />
              </label>
              <label>
                Đơn vị *
                <input
                  value={m.unit}
                  maxLength={30}
                  placeholder="mg / viên"
                  onChange={(e) => update(m.key, { unit: e.target.value })}
                />
              </label>
              <label>
                Số lần/ngày
                <select
                  value={m.frequencyPerDay}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    update(m.key, { frequencyPerDay: n, scheduleTimes: DEFAULT_TIMES[n] })
                  }}
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {`${String(n)} lần/ngày`}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                Giờ uống
                <input
                  value={m.scheduleTimes}
                  maxLength={200}
                  onChange={(e) => update(m.key, { scheduleTimes: e.target.value })}
                />
              </label>
              <label>
                Số ngày
                <input
                  type="number"
                  min={1}
                  max={MAX_DAYS}
                  value={m.durationDays}
                  onChange={(e) => update(m.key, { durationDays: e.target.value })}
                />
              </label>
              <label className="rx-wide">
                Cách dùng *
                <input
                  value={m.instructions}
                  placeholder="VD: Uống sau ăn"
                  onChange={(e) => update(m.key, { instructions: e.target.value })}
                />
              </label>
            </div>
            {days > MAX_DAYS && <div className="rx-warn danger">Mỗi thuốc chỉ được kê tối đa 90 ngày.</div>}
            {days > NORMAL_DAYS && days <= MAX_DAYS && <div className="rx-warn">Trên 30 ngày: chỉ dùng cho bệnh mạn tính theo quy định (tối đa 90 ngày).</div>}
          </div>
        )
      })}
    </div>
  )
}

/** One line per medicine: "Amlodipin 5 mg · 1 lần/ngày (08:00) · 30 ngày · Sau ăn". */
export function MedicineList({ medicines }: { medicines: PrescribedMedicine[] }) {
  return (
    <ol className="rx-list">
      {medicines.map((m, i) => (
        <li key={m.itemId ?? i}>
          <strong>
            {m.medicineName} {m.dosage} {m.unit}
          </strong>
          <span className="appt-muted">
            {' · '}
            {`${String(m.frequencyPerDay)} lần/ngày`} ({m.scheduleTimes.split(',').join(', ')}) ·{' '}
            {`${String(m.durationDays)} ngày`}
            {m.instructions ? ` · ${m.instructions}` : ''}
          </span>
        </li>
      ))}
    </ol>
  )
}

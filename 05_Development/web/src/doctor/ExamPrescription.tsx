import { useEffect, useRef, useState } from 'react'
import { fetchPrescribingContext } from '../api/doctor/appointments'
import { fetchMedicines } from '../api/doctor/prescription'
import { useDebouncedValue } from '../components/useDebouncedValue'
import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { PrescribingContext, PrescribedMedicine } from '../types/appointment'
import type { MedicineOption } from '../types/clinical'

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
export function medicineProblem(medicines: MedicineDraft[]): MessageKey | null {
  const seen = new Set<number>()
  for (const m of medicines) {
    if (m.medicineId === null) return 'rx.error.pick'
    if (seen.has(m.medicineId)) return 'error.DUPLICATE_MEDICINE'
    seen.add(m.medicineId)
    if (!m.dosage.trim() || !/\p{L}/u.test(m.unit)) return 'rx.error.required'
    if (!/\p{L}/u.test(m.instructions)) return 'rx.error.instructions'
    const days = Number(m.durationDays)
    if (!Number.isInteger(days) || days < 1) return 'rx.error.days'
    if (days > MAX_DAYS) return 'error.PRESCRIPTION_TOO_LONG'
    const times = m.scheduleTimes.split(',').map((s) => s.trim()).filter(Boolean)
    if (times.length !== m.frequencyPerDay || times.some((s) => !/^([01]\d|2[0-3]):[0-5]\d$/.test(s))) {
      return 'rx.error.times'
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

/**
 * Search box over the medicine catalog: the list is asked for 300 ms after the doctor stops typing, and a
 * medicine is chosen from the dropdown (by mouse, or arrows and Enter).
 */
function MedicinePicker({
  value,
  disabled,
  onPick,
}: {
  value: { medicineId: number | null; medicineName: string }
  disabled: boolean
  onPick: (option: MedicineOption | null, text: string) => void
}) {
  const { t } = useI18n()
  const [text, setText] = useState(value.medicineName)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [result, setResult] = useState<{ q: string; items: MedicineOption[] } | null>(null)
  const query = useDebouncedValue(text)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    fetchMedicines(query)
      .then((items) => !cancelled && setResult({ q: query, items: items.slice(0, 20) }))
      .catch(() => !cancelled && setResult({ q: query, items: [] }))
    return () => {
      cancelled = true
    }
  }, [query, open])

  // Close the list when the doctor clicks somewhere else.
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (!boxRef.current?.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const items = result?.items ?? []
  const loading = open && result?.q !== query

  const pick = (option: MedicineOption) => {
    setText(option.displayName)
    setOpen(false)
    onPick(option, option.displayName)
  }

  return (
    <div className="rx-picker" ref={boxRef}>
      <input
        value={text}
        maxLength={200}
        disabled={disabled}
        placeholder={t('rx.searchPlaceholder')}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        className={value.medicineId === null && text ? 'rx-unpicked' : undefined}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setText(e.target.value)
          setOpen(true)
          setActive(0)
          if (value.medicineId !== null) onPick(null, e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((i) => Math.min(i + 1, items.length - 1))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((i) => Math.max(i - 1, 0))
          } else if (e.key === 'Enter' && open && items[active]) {
            e.preventDefault()
            pick(items[active])
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {open && (
        <ul className="rx-options" role="listbox">
          {loading && items.length === 0 && <li className="rx-option-empty">{t('rx.searching')}</li>}
          {!loading && items.length === 0 && <li className="rx-option-empty">{t('rx.noMatch')}</li>}
          {items.map((o, i) => (
            <li
              key={o.medicineId}
              role="option"
              aria-selected={i === active}
              className={i === active ? 'rx-option active' : 'rx-option'}
              onMouseEnter={() => setActive(i)}
              onMouseDown={(e) => {
                e.preventDefault()
                pick(o)
              }}
            >
              <strong>{o.displayName}</strong>
              <span>
                {[o.viName, o.route].filter(Boolean).join(' · ')}
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

interface EditorProps {
  appointmentId: number
  medicines: MedicineDraft[]
  onChange: (medicines: MedicineDraft[]) => void
  disabled: boolean
}

/** The "Prescription" part of the plan (P) in the exam note. */
export function PrescriptionEditor({ appointmentId, medicines, onChange, disabled }: EditorProps) {
  const { t } = useI18n()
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
        <span className="rx-title">{t('rx.title')}</span>
        <div className="rx-head-actions">
          {responsible && current.length > 0 && (
            <button type="button" className="appt-action" disabled={disabled} onClick={copyCurrent}>
              {t('rx.copyCurrent').replace('{n}', String(current.length))}
            </button>
          )}
          <button
            type="button"
            className="appt-action primary"
            disabled={disabled}
            onClick={() => onChange([...medicines, emptyMedicine()])}
          >
            + {t('rx.add')}
          </button>
        </div>
      </div>

      {ctx && (
        <div className={ctx.allergies ? 'rx-allergy' : 'rx-allergy none'}>
          {ctx.allergies ? `${t('rx.allergies')}: ${ctx.allergies}` : t('rx.noAllergies')}
        </div>
      )}

      {medicines.length === 0 && <div className="appt-muted">{t('rx.empty')}</div>}
      {overlaps && (
        <div className={responsible ? 'rx-warn' : 'rx-warn danger'}>
          {t(responsible ? 'rx.replaces' : 'rx.alreadyActive')}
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
                aria-label={t('rx.remove')}
                title={t('rx.remove')}
                disabled={disabled}
                onClick={() => onChange(medicines.filter((x) => x.key !== m.key))}
              >
                ×
              </button>
            </div>
            <div className="rx-grid">
              <label className="rx-wide">
                {t('rx.name')} *
                <MedicinePicker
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
                {t('rx.dosage')} *
                <input
                  value={m.dosage}
                  maxLength={100}
                  placeholder="5"
                  onChange={(e) => update(m.key, { dosage: e.target.value })}
                />
              </label>
              <label>
                {t('rx.unit')} *
                <input
                  value={m.unit}
                  maxLength={30}
                  placeholder="mg / viên"
                  onChange={(e) => update(m.key, { unit: e.target.value })}
                />
              </label>
              <label>
                {t('rx.frequency')}
                <select
                  value={m.frequencyPerDay}
                  onChange={(e) => {
                    const n = Number(e.target.value)
                    update(m.key, { frequencyPerDay: n, scheduleTimes: DEFAULT_TIMES[n] })
                  }}
                >
                  {[1, 2, 3, 4].map((n) => (
                    <option key={n} value={n}>
                      {t('rx.perDay').replace('{n}', String(n))}
                    </option>
                  ))}
                </select>
              </label>
              <label>
                {t('rx.times')}
                <input
                  value={m.scheduleTimes}
                  maxLength={200}
                  onChange={(e) => update(m.key, { scheduleTimes: e.target.value })}
                />
              </label>
              <label>
                {t('rx.days')}
                <input
                  type="number"
                  min={1}
                  max={MAX_DAYS}
                  value={m.durationDays}
                  onChange={(e) => update(m.key, { durationDays: e.target.value })}
                />
              </label>
              <label className="rx-wide">
                {t('rx.instructions')} *
                <input
                  value={m.instructions}
                  placeholder={t('rx.instructionsPlaceholder')}
                  onChange={(e) => update(m.key, { instructions: e.target.value })}
                />
              </label>
            </div>
            {days > MAX_DAYS && <div className="rx-warn danger">{t('error.PRESCRIPTION_TOO_LONG')}</div>}
            {days > NORMAL_DAYS && days <= MAX_DAYS && <div className="rx-warn">{t('rx.longWarning')}</div>}
          </div>
        )
      })}
    </div>
  )
}

/** One line per medicine: "Amlodipin 5 mg · 1 lần/ngày (08:00) · 30 ngày · Sau ăn". */
export function MedicineList({ medicines }: { medicines: PrescribedMedicine[] }) {
  const { t } = useI18n()
  return (
    <ol className="rx-list">
      {medicines.map((m, i) => (
        <li key={m.itemId ?? i}>
          <strong>
            {m.medicineName} {m.dosage} {m.unit}
          </strong>
          <span className="appt-muted">
            {' · '}
            {t('rx.perDay').replace('{n}', String(m.frequencyPerDay))} ({m.scheduleTimes.split(',').join(', ')}) ·{' '}
            {t('rx.daysCount').replace('{n}', String(m.durationDays))}
            {m.instructions ? ` · ${m.instructions}` : ''}
          </span>
        </li>
      ))}
    </ol>
  )
}

import { useEffect, useId, useRef, useState } from 'react'
import { fetchMedicines } from '../api/doctor/prescription'
import { useDebouncedValue } from '../components/useDebouncedValue'
import { useI18n } from '../i18n/context'
import type { MedicineOption } from '../types/clinical'
import '../css/medicine-search.css'

/**
 * Search box over the medicine catalog: the list is asked for 300 ms after the doctor stops typing, and a
 * medicine is chosen from the dropdown (by mouse, or arrows and Enter).
 */
export function MedicineSearchInput({
  value,
  disabled,
  compact = false,
  onPick,
}: {
  value: { medicineId: number | null; medicineName: string }
  disabled: boolean
  compact?: boolean
  onPick: (option: MedicineOption | null, text: string) => void
}) {
  const { t } = useI18n()
  const text = value.medicineName
  const optionsId = useId()
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [result, setResult] = useState<{ q: string; items: MedicineOption[]; failed?: boolean } | null>(null)
  const query = useDebouncedValue(text)
  const boxRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    fetchMedicines(query)
      .then((items) => !cancelled && setResult({ q: query, items: items.slice(0, 20) }))
      .catch(() => !cancelled && setResult({ q: query, items: [], failed: true }))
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

  const loading = open && (query !== text || result?.q !== query)
  const items = loading ? [] : result?.items ?? []

  const pick = (option: MedicineOption) => {
    setOpen(false)
    onPick(option, option.displayName)
  }

  return (
    <div className={compact ? "rx-picker rx-picker--compact" : "rx-picker"} ref={boxRef}>
      <input
        value={text}
        maxLength={200}
        disabled={disabled}
        placeholder={t('rx.searchPlaceholder')}
        role="combobox"
        aria-expanded={open}
        aria-autocomplete="list"
        aria-controls={optionsId}
        aria-activedescendant={open && items[active] ? `${optionsId}-${active}` : undefined}
        className={value.medicineId === null && text ? 'rx-unpicked' : undefined}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setOpen(true)
          setActive(0)
          onPick(null, e.target.value)
        }}
        onKeyDown={(e) => {
          if (e.key === 'ArrowDown') {
            e.preventDefault()
            setOpen(true)
            setActive((i) => Math.max(0, Math.min(i + 1, items.length - 1)))
          } else if (e.key === 'ArrowUp') {
            e.preventDefault()
            setActive((i) => Math.max(i - 1, 0))
          } else if (e.key === 'Enter' && open) {
            e.preventDefault()
            if (items[active]) pick(items[active])
          } else if (e.key === 'Escape') {
            setOpen(false)
          }
        }}
      />
      {open && (
        <ul id={optionsId} className="rx-options" role="listbox">
          {loading && items.length === 0 && <li className="rx-option-empty">{t('rx.searching')}</li>}
          {!loading && result?.failed && <li className="rx-option-empty" role="alert">Không tải được danh mục thuốc. Hãy thử tìm lại.</li>}
          {!loading && !result?.failed && items.length === 0 && <li className="rx-option-empty">{t('rx.noMatch')}</li>}
          {items.map((o, i) => (
            <li
              key={o.medicineId}
              id={`${optionsId}-${i}`}
              title={o.displayName}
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
              {!compact && <span>
                {[o.viName, o.route].filter(Boolean).join(' · ')}
              </span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}

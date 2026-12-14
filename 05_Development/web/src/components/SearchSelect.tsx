import { useEffect, useMemo, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import { Icon } from './Icon'

export interface SelectOption {
  value: string
  label: string
}

interface Props {
  id: string
  value: string
  /** The options after the "all" entry. */
  options: SelectOption[]
  onChange: (value: string) => void
  /** Text of the entry that means "no filter" (its value is an empty string). */
  allLabel?: string
  searchPlaceholder?: string
  emptyText?: string
}

/** Same text without Vietnamese accents and case, so "dang nhap" finds "Đăng nhập". */
function plain(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').replace(/đ/gi, 'd').toLowerCase()
}

/**
 * Drop-down list with a search box. Click the field, type to narrow the list, pick with the mouse or with
 * the arrow keys and Enter, Escape closes.
 */
export function SearchSelect({
  id, value, options, onChange, allLabel = 'Tất cả', searchPlaceholder = 'Tìm...', emptyText = 'Không có kết quả',
}: Props) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const box = useRef<HTMLDivElement>(null)
  const searchBox = useRef<HTMLInputElement>(null)

  const all = useMemo<SelectOption[]>(() => [{ value: '', label: allLabel }, ...options], [allLabel, options])
  const shown = useMemo(() => {
    const q = plain(query.trim())
    return q ? all.filter((o) => plain(o.label).includes(q)) : all
  }, [all, query])
  const current = all.find((o) => o.value === value)

  // Close when the click is outside.
  useEffect(() => {
    if (!open) return
    const close = (e: MouseEvent) => {
      if (box.current && !box.current.contains(e.target as Node)) setOpen(false)
    }
    document.addEventListener('mousedown', close)
    return () => document.removeEventListener('mousedown', close)
  }, [open])

  const openList = () => {
    setQuery('')
    setActive(Math.max(0, all.findIndex((o) => o.value === value)))
    setOpen(true)
    setTimeout(() => searchBox.current?.focus(), 0)
  }

  const pick = (option: SelectOption) => {
    onChange(option.value)
    setOpen(false)
  }

  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Escape') {
      setOpen(false)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      setActive((i) => Math.min(i + 1, shown.length - 1))
    } else if (e.key === 'ArrowUp') {
      e.preventDefault()
      setActive((i) => Math.max(i - 1, 0))
    } else if (e.key === 'Enter') {
      e.preventDefault()
      if (shown[active]) pick(shown[active])
    }
  }

  return (
    <div className="ss" ref={box} onKeyDown={onKey}>
      <button type="button" id={id} className="st-input ss-field" aria-haspopup="listbox" aria-expanded={open}
        onClick={() => (open ? setOpen(false) : openList())}>
        <span className="ss-value">{current?.label ?? allLabel}</span>
        <Icon name="chevron" size={16} />
      </button>
      {open && (
        <div className="ss-panel">
          <input ref={searchBox} className="ss-search" placeholder={searchPlaceholder} value={query}
            onChange={(e) => { setQuery(e.target.value); setActive(0) }} />
          <ul className="ss-list" role="listbox">
            {shown.map((o, i) => (
              <li key={o.value || '__all'} role="option" aria-selected={o.value === value}
                className={`ss-option${i === active ? ' ss-option--active' : ''}${o.value === value ? ' ss-option--on' : ''}`}
                onMouseEnter={() => setActive(i)} onClick={() => pick(o)}>
                <span>{o.label}</span>
                {o.value === value && <Icon name="tick" size={16} />}
              </li>
            ))}
            {shown.length === 0 && <li className="ss-empty">{emptyText}</li>}
          </ul>
        </div>
      )}
    </div>
  )
}

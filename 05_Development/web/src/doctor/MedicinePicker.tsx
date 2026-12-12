import { useEffect, useRef, useState } from 'react'
import type { KeyboardEvent } from 'react'
import type { MedicineOption } from '../types/clinical'

interface Props {
  id: string
  value: number | null
  medicines: MedicineOption[]
  disabled: boolean
  onChange: (medicine: MedicineOption | null) => void
}

/** A bounded select popup; focus stays on the trigger for keyboard navigation. */
export function MedicinePicker({ id, value, medicines, disabled, onChange }: Props) {
  const root = useRef<HTMLDivElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const [position, setPosition] = useState({ up: false, maxHeight: 264 })
  const typed = useRef({ text: '', at: 0 })
  const selected = medicines.find(row => row.medicineId === value)
  const options = [{ medicineId: null, displayName: 'Chọn thuốc từ danh mục' }, ...medicines]

  useEffect(() => {
    if (!open) return
    function outside(event: PointerEvent) {
      if (event.target instanceof Node && !root.current?.contains(event.target)) setOpen(false)
    }
    function close() { setOpen(false) }
    function scroll(event: Event) {
      if (!(event.target instanceof Node && menu.current?.contains(event.target))) close()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('scroll', scroll, true)
    window.addEventListener('resize', close)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('scroll', scroll, true)
      window.removeEventListener('resize', close)
    }
  }, [open])

  useEffect(() => {
    const list = menu.current
    const option = list?.children[active] as HTMLElement | undefined
    if (!list || !option) return
    if (option.offsetTop < list.scrollTop) list.scrollTop = option.offsetTop
    else if (option.offsetTop + option.offsetHeight > list.scrollTop + list.clientHeight) {
      list.scrollTop = option.offsetTop + option.offsetHeight - list.clientHeight
    }
  }, [open, active])

  function choose(index: number) {
    onChange(medicines.find(row => row.medicineId === options[index].medicineId) ?? null)
    setOpen(false)
  }

  function show(index: number) {
    const bounds = root.current?.getBoundingClientRect()
    const dialog = root.current?.closest('dialog')?.getBoundingClientRect()
    const scroll = root.current?.closest('.dr-rx-edit-scroll')?.getBoundingClientRect()
    if (bounds) {
      const above = bounds.top - Math.max(8, (dialog?.top ?? 0) + 8, scroll?.top ?? 0) - 4
      const below = Math.min(innerHeight - 8, (dialog?.bottom ?? innerHeight) - 8,
        scroll?.bottom ?? innerHeight) - bounds.bottom - 4
      const up = below < Math.min(264, innerHeight * .4) && above > below
      setPosition({ up, maxHeight: Math.max(44, Math.min(264, innerHeight * .4, up ? above : below)) })
    }
    setActive(index)
    setOpen(true)
  }

  function keyDown(event: KeyboardEvent<HTMLButtonElement>) {
    if (event.key === 'Escape' && open) {
      event.preventDefault()
      event.stopPropagation()
      setOpen(false)
    } else if (event.key === 'Tab') setOpen(false)
    else if (['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
      event.preventDefault()
      const current = open ? active : Math.max(0, options.findIndex(row => row.medicineId === value))
      show(event.key === 'Home' ? 0 : event.key === 'End' ? options.length - 1
        : Math.max(0, Math.min(options.length - 1, current + (event.key === 'ArrowDown' ? 1 : -1))))
    } else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault()
      if (open) choose(active)
      else show(Math.max(0, options.findIndex(row => row.medicineId === value)))
    } else if (event.key.length === 1 && !event.ctrlKey && !event.metaKey && !event.altKey) {
      const text = (event.timeStamp - typed.current.at < 700 ? typed.current.text : '') + event.key.toLowerCase()
      typed.current = { text, at: event.timeStamp }
      const index = options.findIndex(row => row.displayName.toLowerCase().startsWith(text))
      if (index >= 0) show(index)
    }
  }

  return <div ref={root} className="dr-rx-picker" onBlur={event => {
    if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
  }}>
    <button id={id} data-field="medicineId" type="button" className="dr-input dr-rx-picker-trigger" role="combobox"
      aria-labelledby={`${id}-label`} aria-haspopup="listbox" aria-expanded={open && !disabled}
      aria-controls={`${id}-list`} aria-activedescendant={open && !disabled ? `${id}-option-${active}` : undefined}
      disabled={disabled} onKeyDown={keyDown} onClick={() => {
        if (open) setOpen(false)
        else show(Math.max(0, options.findIndex(row => row.medicineId === value)))
      }}>
      <span>{selected?.displayName || 'Chọn thuốc từ danh mục'}</span>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
    </button>
    {open && !disabled && <div ref={menu} id={`${id}-list`} className="dr-rx-picker-menu"
      data-side={position.up ? 'up' : 'down'} style={{ maxHeight: position.maxHeight }}
      role="listbox" aria-labelledby={`${id}-label`}>
      {options.map((option, index) => <div key={option.medicineId ?? 'empty'} role="option"
        id={`${id}-option-${index}`} aria-selected={option.medicineId === value}
        className={index === active ? 'dr-rx-picker-option dr-rx-picker-option--active' : 'dr-rx-picker-option'}
        onMouseDown={event => event.preventDefault()} onClick={() => choose(index)}>
        {option.displayName}
      </div>)}
    </div>}
  </div>
}

import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

interface Props {
  patientId: number
  conditions: string[]
}

export function PatientConditions({ patientId, conditions }: Props) {
  const [open, setOpen] = useState(false)
  const [position, setPosition] = useState({ left: 0, top: 0 })
  const button = useRef<HTMLButtonElement>(null)
  const tooltip = useRef<HTMLDivElement>(null)
  const tooltipId = useId()
  const closeTimer = useRef<number | undefined>(undefined)
  const show = () => {
    window.clearTimeout(closeTimer.current)
    setOpen(true)
  }
  const leave = () => {
    window.clearTimeout(closeTimer.current)
    closeTimer.current = window.setTimeout(() => setOpen(false), 200)
  }

  useEffect(() => () => window.clearTimeout(closeTimer.current), [])

  useLayoutEffect(() => {
    if (!open || !button.current || !tooltip.current) return
    const place = () => {
      if (!button.current || !tooltip.current) return
      const rect = button.current.getBoundingClientRect()
      const bounds = tooltip.current.getBoundingClientRect()
      if (rect.bottom < 0 || rect.top > window.innerHeight) {
        setOpen(false)
        return
      }
      setPosition({
        left: Math.max(12, Math.min(rect.left, window.innerWidth - bounds.width - 12)),
        top: rect.bottom + bounds.height + 8 < window.innerHeight - 12
          ? rect.bottom + 8 : Math.max(12, rect.top - bounds.height - 8),
      })
    }
    place()
    const hide = () => setOpen(false)
    const outside = (event: PointerEvent) => {
      if (event.target instanceof Node && !button.current?.contains(event.target)
        && !tooltip.current?.contains(event.target)) hide()
    }
    const dismiss = (event: KeyboardEvent) => { if (event.key === 'Escape') hide() }
    window.addEventListener('scroll', place, true)
    window.addEventListener('resize', place)
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', dismiss)
    return () => {
      window.removeEventListener('scroll', place, true)
      window.removeEventListener('resize', place)
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('keydown', dismiss)
    }
  }, [open])

  if (conditions.length === 0) return <span className="dr-pl-muted">Chưa ghi nhận</span>
  return (
    <div className="dr-pl-condition-tags">
      <span className="dr-pl-condition-tag">{conditions[0]}</span>
      {conditions.length > 1 && <button ref={button} type="button" className="dr-pl-condition-more"
        aria-label={`Xem ${conditions.length - 1} bệnh mạn tính khác của bệnh nhân ${patientId}`}
        aria-expanded={open} aria-describedby={open ? tooltipId : undefined}
        onMouseEnter={show} onMouseLeave={leave}
        onFocus={show} onBlur={leave}
        onClick={show}
        onKeyDown={event => { if (event.key === 'Escape') setOpen(false) }}>
        +{conditions.length - 1}
      </button>}
      {open && createPortal(
        <div ref={tooltip} id={tooltipId} role="tooltip" className="dr-pl-tooltip"
          onMouseEnter={show} onMouseLeave={leave}
          style={{ left: position.left, top: position.top }}>
          <strong>Bệnh mạn tính khác</strong>
          <ul>{conditions.slice(1).map((name, index) => <li key={`${index}-${name}`}>{name}</li>)}</ul>
        </div>, document.body,
      )}
    </div>
  )
}

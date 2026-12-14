import { useEffect, useId, type ReactNode } from 'react'
import { Icon } from './Icon'
import '../css/staff.css'

interface Props {
  title: string
  subtitle?: string
  /** Called by the close button, by Escape and (if `closeOnBackdrop`) by a click outside. */
  onClose: () => void
  /** False while something is being saved: the dialog cannot be closed. */
  closable?: boolean
  /** A form with typed text should not vanish on a stray click, so it turns this off. */
  closeOnBackdrop?: boolean
  children: ReactNode
}

/** Dialog in the style of ST_DoiBacSi: dark backdrop, white card, title, close button. */
export function Modal({ title, subtitle, onClose, closable = true, closeOnBackdrop = true, children }: Props) {
  const titleId = useId()

  useEffect(() => {
    if (!closable) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [closable, onClose])

  return (
    <div className="st-dialog-backdrop" role="presentation" onClick={() => closable && closeOnBackdrop && onClose()}>
      <div
        className="st-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="st-dialog-head">
          <div>
            <h3 id={titleId}>{title}</h3>
            {subtitle && <p>{subtitle}</p>}
          </div>
          <button type="button" className="st-dialog-close" aria-label="Đóng" disabled={!closable} onClick={onClose}>
            <Icon name="close" size={18} />
          </button>
        </div>
        {children}
      </div>
    </div>
  )
}

import { useRef } from 'react'
import type { MedicineOption, PrescriptionItem } from '../types/clinical'
import { MedicinePicker } from './MedicinePicker'
import type { PrescriptionItemDraft } from './prescriptionItems'

interface Props {
  item: PrescriptionItemDraft
  original?: PrescriptionItem
  index: number
  expanded: boolean
  disabled: boolean
  canRemove: boolean
  medicines: MedicineOption[] | null
  onToggle: () => void
  onChange: (patch: Partial<PrescriptionItemDraft>) => void
  onRemove: () => void
}

export function PrescriptionItemEditor({ item, original, index, expanded, disabled, canRemove,
  medicines, onToggle, onChange, onRemove }: Props) {
  const name = item.medicineName || `Thuốc mới ${index + 1}`
  const identityLocked = Boolean(original?.medicineId)
  const edited = original && (['medicineId', 'medicineName', 'dosage', 'unit', 'scheduleTimes', 'instructions'] as const)
    .some(field => item[field] !== (original[field] ?? (field === 'medicineId' ? null : '')))
    || Boolean(original && item.durationDays !== String(original.durationDays))
  const medicineField = `rx-edit-medicine-${item.key}`
  const toggle = useRef<HTMLButtonElement>(null)

  return <tbody className={`dr-rx-editor${expanded ? ' dr-rx-editor--open' : ''}`}
    data-item-key={item.key} aria-label={`Thuốc ${index + 1}`}>
    <tr className="dr-rx-item-row">
      <td className="dr-rx-item-number">{String(index + 1).padStart(2, '0')}</td>
      <th scope="row"><span className="dr-rx-item-name">{name}
        {edited && <small className="dr-rx-edited">Đã chỉnh sửa</small>}</span></th>
      <td className="dr-rx-item-action"><button ref={toggle} type="button" className="dr-rx-item-toggle"
        aria-label={`${expanded ? 'Thu gọn' : 'Sửa'} ${name}`} title={expanded ? 'Thu gọn' : 'Sửa thuốc'}
        aria-expanded={expanded} aria-controls={`rx-edit-item-${item.key}`} onClick={onToggle}>
        <svg viewBox="0 0 24 24" aria-hidden="true">{expanded ? <path d="m6 15 6-6 6 6" />
          : <path d="m16 3 5 5M4 20l5-1L21 7a2.1 2.1 0 0 0-4-4L5 15l-1 5Z" />}</svg>
      </button></td>
    </tr>
    <tr id={`rx-edit-item-${item.key}`} hidden={!expanded} className="dr-rx-item-detail-row"><td colSpan={3}>
    <div className="dr-rx-item-body">
      {!identityLocked && <div className="dr-rx-field"><label id={`${medicineField}-label`} htmlFor={medicineField}>Tên thuốc</label>
        <MedicinePicker id={medicineField} value={item.medicineId} medicines={medicines ?? []}
            disabled={disabled || !medicines} onChange={selected => onChange({
              medicineId: selected?.medicineId ?? null, medicineName: selected?.displayName ?? '',
              unit: original ? item.unit : selected?.defaultUnit ?? '',
            })} />
        {original && !original.medicineId && <small>Thuốc cũ: {original.medicineName}. Vui lòng chọn lại từ danh mục.</small>}
      </div>}
      <div className="dr-rx-editor-grid">
        <label className="dr-rx-field">Liều mỗi lần
          <input className="dr-input" data-field="dosage" required maxLength={100} value={item.dosage}
            onChange={event => onChange({ dosage: event.target.value })} /></label>
        <label className="dr-rx-field">Đơn vị
          <input className="dr-input" data-field="unit" required maxLength={30} readOnly={Boolean(original)} value={item.unit}
            onChange={event => onChange({ unit: event.target.value })} /></label>
        <label className="dr-rx-field">Số ngày dùng
          <input className="dr-input" data-field="durationDays" type="number" required min={1} max={90} value={item.durationDays}
            onChange={event => onChange({ durationDays: event.target.value })} /></label>
        <label className="dr-rx-field dr-rx-schedule-field">Giờ uống
          <input className="dr-input" data-field="scheduleTimes" aria-label="Giờ uống (HH:mm, cách nhau bằng dấu phẩy)"
            placeholder="07:00, 19:30" required maxLength={200} value={item.scheduleTimes}
            onChange={event => onChange({ scheduleTimes: event.target.value })} /></label>
        <div className="dr-rx-field dr-rx-instructions-field">
          <label htmlFor={`rx-edit-instructions-${item.key}`}>Hướng dẫn dùng thuốc</label>
          <textarea id={`rx-edit-instructions-${item.key}`} className="dr-textarea dr-rx-instructions"
            data-field="instructions" required maxLength={2000} value={item.instructions}
            onChange={event => onChange({ instructions: event.target.value })} />
        </div>
      </div>
      <div className="dr-rx-item-foot">
        <button type="button" className="dr-link-btn dr-rx-remove" disabled={!canRemove}
          onClick={onRemove}>Bỏ thuốc {index + 1}</button>
        <button type="button" className="dr-link-btn" onClick={() => {
          onToggle()
          toggle.current?.focus()
        }}>Thu gọn</button></div>
    </div>
    </td></tr>
  </tbody>
}

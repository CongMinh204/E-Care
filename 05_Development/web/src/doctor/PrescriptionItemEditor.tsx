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

  return <section className="dr-rx-editor" data-item-key={item.key} aria-label={`Thuốc ${index + 1}`}>
    <h3><button type="button" className="dr-rx-item-toggle" aria-expanded={expanded}
      aria-controls={`rx-edit-item-${item.key}`} onClick={onToggle}>
      <span className="dr-rx-item-number">{String(index + 1).padStart(2, '0')}</span>
      <span className="dr-rx-item-heading"><span className="dr-rx-item-name">{name}
        {edited && <small className="dr-rx-edited">Đã chỉnh sửa</small>}</span>
        <span className="dr-rx-item-summary">{item.dosage || '—'} {item.unit}/lần
          {' · '}{item.scheduleTimes.split(',').map(time => time.trim()).join(' & ') || 'Chưa nhập giờ'}
          {' · '}{item.durationDays || '—'} ngày</span>
      </span>
      <span className="dr-rx-item-action">{expanded ? 'Thu gọn' : 'Sửa'}
        <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m7 10 5 5 5-5" /></svg>
      </span>
    </button></h3>
    <div id={`rx-edit-item-${item.key}`} hidden={!expanded} className="dr-rx-item-body">
      <div className="dr-rx-field"><label id={`${medicineField}-label`} htmlFor={medicineField}>Tên thuốc</label>
        {identityLocked ? <input id={medicineField} data-field="medicineName" className="dr-input" readOnly value={item.medicineName} />
          : <MedicinePicker id={medicineField} value={item.medicineId} medicines={medicines ?? []}
            disabled={disabled || !medicines} onChange={selected => onChange({
              medicineId: selected?.medicineId ?? null, medicineName: selected?.displayName ?? '',
              unit: original ? item.unit : selected?.defaultUnit ?? '',
            })} />}
        {original && !original.medicineId && <small>Thuốc cũ: {original.medicineName}. Vui lòng chọn lại từ danh mục.</small>}
      </div>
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
        <label className="dr-rx-field dr-rx-field--wide">Giờ uống (HH:mm, cách nhau bằng dấu phẩy)
          <input className="dr-input" data-field="scheduleTimes" required maxLength={200} value={item.scheduleTimes}
            onChange={event => onChange({ scheduleTimes: event.target.value })} /></label>
        <div className="dr-rx-field dr-rx-field--wide">
          <label htmlFor={`rx-edit-instructions-${item.key}`}>Hướng dẫn dùng thuốc</label>
          <textarea id={`rx-edit-instructions-${item.key}`} className="dr-textarea dr-rx-instructions"
            data-field="instructions" required maxLength={2000} value={item.instructions}
            onChange={event => onChange({ instructions: event.target.value })} />
        </div>
      </div>
      <div className="dr-rx-item-foot"><span>Số ngày dùng tính từ ngày bắt đầu đơn.</span>
        <button type="button" className="dr-link-btn dr-rx-remove" disabled={!canRemove}
          onClick={onRemove}>Bỏ thuốc {index + 1}</button></div>
    </div>
  </section>
}

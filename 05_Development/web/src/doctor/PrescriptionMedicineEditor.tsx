import type { PrescriptionItemDraft } from './prescriptionItems'
import { MedicineSearchInput } from './MedicineSearchInput'

interface Props {
  item: PrescriptionItemDraft
  index: number
  expanded: boolean
  disabled: boolean
  canRemove: boolean
  onToggle: () => void
  onChange: (patch: Partial<PrescriptionItemDraft>) => void
  onRemove: () => void
}

export function PrescriptionMedicineEditor({ item, index, expanded, disabled, canRemove, onToggle, onChange, onRemove }: Props) {
  const name = item.medicineName || `Thuốc ${index + 1} · Chưa chọn`
  return <section className="dr-rx-medicine" data-item-key={item.key} aria-label={`Thuốc ${index + 1}`}>
    <div className="dr-rx-medicine-head">
      <button type="button" disabled={disabled} onClick={onToggle} aria-expanded={expanded}
        aria-controls={`rx-create-item-${item.key}`} title={name}>
        <span>{index + 1}. {name}</span><span aria-hidden="true">{expanded ? '⌃' : '⌄'}</span>
      </button>
      <button type="button" className="dr-link-btn" disabled={disabled || !canRemove}
        aria-label={`Bỏ thuốc ${index + 1}`} onClick={onRemove}>×</button>
    </div>
    <div id={`rx-create-item-${item.key}`} hidden={!expanded} className="dr-rx-medicine-body">
      <label className="dr-rx-field">Tên thuốc
        <MedicineSearchInput value={item} compact disabled={disabled} onPick={(option, text) => onChange({
          medicineId: option?.medicineId ?? null, medicineName: text, unit: option ? option.defaultUnit : item.unit,
        })} />
      </label>
      <div className="dr-rx-create-grid">
        <label className="dr-rx-field">Liều mỗi lần
          <input className="dr-input" data-field="dosage" disabled={disabled} maxLength={100} value={item.dosage}
            placeholder="1" onChange={e => onChange({ dosage: e.target.value })} /></label>
        <label className="dr-rx-field">Đơn vị
          <input className="dr-input" data-field="unit" disabled={disabled} maxLength={30} value={item.unit}
            onChange={e => onChange({ unit: e.target.value })} /></label>
        <label className="dr-rx-field">Số ngày dùng
          <input className="dr-input" data-field="durationDays" disabled={disabled} type="number" min={1} max={90}
            value={item.durationDays} onChange={e => onChange({ durationDays: e.target.value })} /></label>
        <label className="dr-rx-field">Giờ uống (HH:mm)
          <input className="dr-input" data-field="scheduleTimes" disabled={disabled} maxLength={200} value={item.scheduleTimes}
            placeholder="08:00, 20:00" onChange={e => onChange({ scheduleTimes: e.target.value })} /></label>
      </div>
      <label className="dr-rx-field">Hướng dẫn dùng thuốc
        <textarea aria-label="Hướng dẫn dùng thuốc" className="dr-textarea" data-field="instructions" disabled={disabled} maxLength={2000} rows={2}
          value={item.instructions} placeholder="Uống sau ăn…" onChange={e => onChange({ instructions: e.target.value })} /></label>
      <button type="button" className="dr-link-btn" disabled={disabled} onClick={onToggle}>Thu gọn</button>
    </div>
  </section>
}

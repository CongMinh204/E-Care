import { useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import { fetchMedicines, fetchPrescription, updatePrescription } from '../api/doctor/prescription'
import { errorMessage, useI18n } from '../i18n/context'
import type { MedicineOption, Prescription, UpdatePrescriptionRequest } from '../types/clinical'
import { getPrescriptionErrorMessage } from './clinicalErrors'
import { buildPrescriptionUpdate, currentPrescriptionItems, PrescriptionItemDraftError } from './prescriptionItems'
import type { PrescriptionItemDraft } from './prescriptionItems'
import { PrescriptionItemEditor } from './PrescriptionItemEditor'
import { getPrescriptionEndDate } from './prescriptionView'

interface Props {
  patientId: string
  prescriptionId: number
  onClose: () => void
  onSaved: (prescription: Prescription) => void
}

export function PrescriptionEditDialog({ patientId, prescriptionId, onClose, onSaved }: Props) {
  const { t } = useI18n()
  const dialog = useRef<HTMLDialogElement>(null)
  const alive = useRef(true)
  const pending = useRef(false)
  const nextKey = useRef(1)
  const [prescription, setPrescription] = useState<Prescription | null>(null)
  const [loadError, setLoadError] = useState<unknown>(null)
  const [loadRetry, setLoadRetry] = useState(0)
  const [medicines, setMedicines] = useState<MedicineOption[] | null>(null)
  const [catalogError, setCatalogError] = useState<unknown>(null)
  const [catalogRetry, setCatalogRetry] = useState(0)
  const [header, setHeader] = useState<Omit<UpdatePrescriptionRequest, 'items'>>({ startDate: '' })
  const [items, setItems] = useState<PrescriptionItemDraft[]>([])
  const [expandedKey, setExpandedKey] = useState<number | null>(null)
  const [dirty, setDirty] = useState(false)
  const [discarding, setDiscarding] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')

  useEffect(() => {
    alive.current = true
    const element = dialog.current
    const opener = document.activeElement
    element?.showModal()
    return () => {
      alive.current = false
      element?.close()
      if (opener instanceof HTMLElement && opener.isConnected) opener.focus()
    }
  }, [])

  useEffect(() => {
    let active = true
    fetchPrescription(prescriptionId).then(data => {
      if (!active) return
      if (String(data.patientId) !== patientId || data.prescriptionId !== prescriptionId) {
        setLoadError(new ApiError(404, 'NOT_FOUND'))
        return
      }
      setPrescription(data)
      setHeader({ diagnosis: data.diagnosis, startDate: data.startDate, endDate: data.endDate, notes: data.notes })
      setItems(currentPrescriptionItems(data.items).map((item, index) => ({
        key: index, itemId: item.itemId, medicineId: item.medicineId ?? null, medicineName: item.medicineName,
        dosage: item.dosage, unit: item.unit, scheduleTimes: item.scheduleTimes,
        durationDays: String(item.durationDays), instructions: item.instructions ?? '',
      })))
      nextKey.current = data.items.length
      setLoadError(null)
    }).catch(err => { if (active) setLoadError(err) })
    return () => { active = false }
  }, [patientId, prescriptionId, loadRetry])

  useEffect(() => {
    let active = true
    fetchMedicines().then(data => {
      if (active) { setMedicines(data); setCatalogError(null) }
    }).catch(err => { if (active) setCatalogError(err) })
    return () => { active = false }
  }, [catalogRetry])

  function requestClose() {
    if (pending.current) return
    if (dirty) setDiscarding(true)
    else onClose()
  }

  function changeHeader(field: keyof Omit<UpdatePrescriptionRequest, 'items'>, value: string) {
    setHeader(previous => ({ ...previous, [field]: value }))
    setDirty(true)
  }

  function changeItem(key: number, patch: Partial<PrescriptionItemDraft>) {
    setItems(previous => previous.map(item => item.key === key ? { ...item, ...patch } : item))
    setDirty(true)
  }

  async function save(event: FormEvent) {
    event.preventDefault()
    if (pending.current || discarding || !medicines || prescription?.status !== 'Active') return
    const invalid = event.currentTarget.querySelector<HTMLInputElement | HTMLTextAreaElement>('input:invalid, textarea:invalid')
    if (invalid) {
      const editor = invalid.closest<HTMLElement>('[data-item-key]')
      if (editor) setExpandedKey(Number(editor.dataset.itemKey))
      requestAnimationFrame(() => { if (alive.current) invalid.reportValidity() })
      return
    }
    let body: UpdatePrescriptionRequest
    try {
      body = buildPrescriptionUpdate(header, items, medicines)
    } catch (err) {
      if (err instanceof PrescriptionItemDraftError) {
        setExpandedKey(err.itemKey)
        requestAnimationFrame(() => dialog.current?.querySelector<HTMLElement>(
          `[data-item-key="${err.itemKey}"] [data-field="${err.field}"]`)?.focus())
      }
      const cause = err instanceof PrescriptionItemDraftError ? err.cause : err
      setError(cause instanceof ApiError ? getPrescriptionErrorMessage(cause) ?? errorMessage(t, cause)
        : cause instanceof Error ? cause.message : errorMessage(t, cause))
      return
    }
    pending.current = true
    setBusy(true)
    setError('')
    try {
      const updated = await updatePrescription(prescriptionId, body)
      if (alive.current) onSaved(updated)
    } catch (err) {
      if (alive.current) {
        setError(getPrescriptionErrorMessage(err) ?? errorMessage(t, err))
        if (err instanceof ApiError && err.fieldErrors) {
          const fields = Object.keys(err.fieldErrors).map(field => /^items\[(\d+)]\.(\w+)$/.exec(field))
            .filter(match => match !== null).map(match => ({ key: items[Number(match[1])]?.key, field: match[2] }))
            .filter(row => row.key !== undefined)
          const first = fields[0]
          if (first) {
            setExpandedKey(first.key!)
            requestAnimationFrame(() => dialog.current?.querySelector<HTMLElement>(
              `[data-item-key="${first.key}"] [data-field="${first.field}"]`)?.focus())
          }
        }
      }
    } finally {
      pending.current = false
      if (alive.current) setBusy(false)
    }
  }

  const endDate = getPrescriptionEndDate(header.startDate, items.map(item => Number(item.durationDays)))

  return <dialog ref={dialog} className="dr-modal dr-rx-dialog dr-rx-edit-dialog" aria-labelledby="rx-edit-title"
    onCancel={event => { event.preventDefault(); requestClose() }}>
    <div className="dr-rx-dialog-head">
      <div><h2 id="rx-edit-title">Sửa đơn #{prescriptionId}</h2>
        {prescription && <p className="dr-rx-muted">Buổi khám #{prescription.appointmentId}
          {prescription.doctorName ? ` · ${prescription.doctorName}` : ''}</p>}</div>
      <button type="button" className="dr-modal__close" aria-label="Đóng form sửa" disabled={busy}
        onClick={requestClose}>×</button>
    </div>
    {loadError ? <div role="alert" className="dr-rx-error">
      <p>Không tải được đơn thuốc. {errorMessage(t, loadError)}</p>
      <button type="button" className="dr-btn dr-btn--soft" onClick={() => {
        setLoadError(null); setLoadRetry(value => value + 1)
      }}>Thử lại đơn thuốc</button>
    </div> : !prescription ? <p>Đang tải đơn thuốc...</p> : prescription.status !== 'Active' ? (
      <p role="alert" className="dr-rx-error">Đơn thuốc không còn ở trạng thái đang dùng, không thể sửa.</p>
    ) : <form onSubmit={save} noValidate>
      <div className="dr-rx-edit-scroll">
      {catalogError ? <div role="alert" className="dr-rx-error">
        <p>Không tải được danh mục thuốc. {errorMessage(t, catalogError)}</p>
        <button type="button" className="dr-btn dr-btn--soft" onClick={() => {
          setCatalogError(null); setCatalogRetry(value => value + 1)
        }}>Thử lại danh mục</button>
      </div> : !medicines ? <p className="dr-rx-muted">Đang tải danh mục thuốc...</p> : null}
      <fieldset disabled={busy || discarding} className="dr-rx-fieldset">
        <div className="dr-rx-form-grid">
          <label className="dr-rx-field dr-rx-field--wide">Chẩn đoán
            <input className="dr-input" readOnly value={header.diagnosis ?? ''} /></label>
          <label className="dr-rx-field">Ngày bắt đầu
            <input type="date" className="dr-input" required readOnly={prescription.startDateEditable !== true} value={header.startDate}
              onChange={event => changeHeader('startDate', event.target.value)} /></label>
          <label className="dr-rx-field">Ngày kết thúc (tự tính)
            <input type="date" className="dr-input" readOnly value={endDate} /></label>
        </div>
        <div className="dr-rx-edit-medicines-head">
          <h3>Thuốc trong đơn <span className="dr-rx-count">{items.length}</span></h3>
          <button type="button" className="dr-link-btn dr-rx-add" onClick={() => {
            const key = nextKey.current++
            setItems(previous => [...previous, { key, medicineId: null, medicineName: '',
              dosage: '', unit: '', scheduleTimes: '', durationDays: '7', instructions: '' }])
            setDirty(true)
            setExpandedKey(key)
          }}><span aria-hidden="true">＋</span> Thêm thuốc</button>
        </div>
        <table className="dr-rx-edit-table" aria-label="Thuốc trong đơn">
          <colgroup><col className="dr-rx-edit-col-number" /><col /><col className="dr-rx-edit-col-action" /></colgroup>
          <thead><tr><th scope="col">STT</th><th scope="col">Tên thuốc</th><th scope="col">Sửa</th></tr></thead>
          {items.map((item, index) => <PrescriptionItemEditor key={item.key} item={item} index={index}
          original={prescription.items.find(row => row.itemId === item.itemId)} medicines={medicines}
          expanded={expandedKey === item.key} disabled={busy || discarding} canRemove={items.length > 1}
          onToggle={() => setExpandedKey(previous => previous === item.key ? null : item.key)}
          onChange={patch => changeItem(item.key, patch)} onRemove={() => {
            setItems(previous => previous.filter(row => row.key !== item.key))
            setExpandedKey(previous => previous === item.key ? null : previous)
            setDirty(true)
          }} />)}
        </table>
        <div className="dr-rx-field"><label htmlFor="rx-edit-note">Ghi chú đơn thuốc</label>
          <textarea id="rx-edit-note" className="dr-textarea" value={header.notes ?? ''}
            onChange={event => changeHeader('notes', event.target.value)} /></div>
      </fieldset>
      {error && <p role="alert" className="dr-rx-error">{error}</p>}
      </div>
      <div className="dr-rx-dialog-actions">
        <button type="button" className="dr-btn dr-btn--soft" disabled={busy} onClick={requestClose}>Hủy</button>
        <button type="submit" className="dr-btn" disabled={busy || discarding || !medicines || Boolean(catalogError)}>
          {busy ? 'Đang lưu...' : 'Lưu thay đổi'}</button>
      </div>
    </form>}
    {discarding && <div className="dr-rx-discard" role="alert">
      <p>Bỏ các thay đổi chưa lưu?</p>
      <div className="dr-actions">
        <button type="button" className="dr-btn dr-btn--soft" disabled={busy}
          onClick={() => setDiscarding(false)}>Tiếp tục chỉnh sửa</button>
        <button type="button" className="dr-btn dr-btn--danger" disabled={busy}
          onClick={() => { if (!pending.current) onClose() }}>Bỏ thay đổi và đóng</button>
      </div>
    </div>}
  </dialog>
}

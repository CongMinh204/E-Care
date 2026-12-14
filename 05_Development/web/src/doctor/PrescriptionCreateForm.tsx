import { useEffect, useRef, useState } from 'react'
import { createPrescription } from '../api/doctor/prescription'
import { errorMessage, useI18n } from '../i18n/context'
import type { PatientProfile, Prescription } from '../types/clinical'
import { getPrescriptionErrorMessage } from './clinicalErrors'
import { clinicDateTime } from './patientOverview'
import { buildPrescriptionCreate, PrescriptionItemDraftError, type PrescriptionItemDraft } from './prescriptionItems'
import { PrescriptionMedicineEditor } from './PrescriptionMedicineEditor'

interface Props {
  patientId: string
  profile: PatientProfile | null
  disabled: boolean
  onBusy: (busy: boolean) => void
  onCreated: (prescription: Prescription) => void
}

function emptyItem(key: number): PrescriptionItemDraft {
  return { key, medicineId: null, medicineName: '', dosage: '', unit: '', scheduleTimes: '08:00', durationDays: '7', instructions: '' }
}

export function PrescriptionCreateForm({ patientId, profile, disabled, onBusy, onCreated }: Props) {
  const { t } = useI18n()
  const alive = useRef(true)
  const pending = useRef(false)
  const nextKey = useRef(2)
  const form = useRef<HTMLFormElement>(null)
  const [diagnosis, setDiagnosis] = useState('')
  const [notes, setNotes] = useState('')
  const [items, setItems] = useState<PrescriptionItemDraft[]>([emptyItem(1)])
  const [expanded, setExpanded] = useState(new Set([1]))
  const [error, setError] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const verified = profile && String(profile.patientId) === patientId

  useEffect(() => {
    alive.current = true
    return () => { alive.current = false }
  }, [])

  function reset() {
    const key = nextKey.current++
    setItems([emptyItem(key)]); setExpanded(new Set([key])); setDiagnosis(''); setNotes('')
    setError('')
  }

  function focusItem(key: number, field?: string) {
    setExpanded(previous => new Set(previous).add(key))
    requestAnimationFrame(() => {
      if (!alive.current) return
      const row = form.current?.querySelector(`[data-item-key="${key}"]`)
      const input = row?.querySelector<HTMLElement>(field && field !== 'medicineId'
        ? `[data-field="${field}"]` : '[role="combobox"]')
      input?.focus()
    })
  }

  async function submit() {
    if (pending.current || disabled || !verified) return
    setError('')
    let body
    try {
      const startDate = clinicDateTime(new Date()).slice(0, 10)
      body = buildPrescriptionCreate({ patientId: Number(patientId), diagnosis, startDate, notes }, items)
    } catch (err) {
      if (err instanceof PrescriptionItemDraftError) focusItem(err.itemKey, err.field)
      setError(getPrescriptionErrorMessage(err instanceof PrescriptionItemDraftError ? err.cause : err) ?? errorMessage(t, err))
      return
    }
    pending.current = true
    setSubmitting(true)
    onBusy(true)
    try {
      const prescription = await createPrescription(body)
      if (!alive.current) return
      reset()
      onCreated(prescription)
    } catch (err) {
      if (alive.current) setError(getPrescriptionErrorMessage(err) ?? errorMessage(t, err))
    } finally {
      pending.current = false
      if (alive.current) { setSubmitting(false); onBusy(false) }
    }
  }

  return <section className="dr-card dr-rx-create" aria-labelledby="rx-create-title">
    <h3 id="rx-create-title">Kê đơn mới</h3>
    {!verified && <p className="dr-rx-muted">Cần xác nhận thông tin bệnh nhân trước khi kê đơn.</p>}
    <form ref={form} noValidate onSubmit={e => { e.preventDefault(); void submit() }}>
      <fieldset disabled={disabled || !verified}>
        <label className="dr-rx-field">Chẩn đoán
          <input aria-label="Chẩn đoán" className="dr-input dr-rx-diagnosis-input" maxLength={2000} value={diagnosis} onChange={e => setDiagnosis(e.target.value)} /></label>
        {items.map((item, index) => <PrescriptionMedicineEditor key={item.key} item={item} index={index}
          expanded={expanded.has(item.key)} disabled={disabled || !verified} canRemove={items.length > 1}
          onToggle={() => setExpanded(previous => {
            const next = new Set(previous)
            if (next.has(item.key)) next.delete(item.key); else next.add(item.key)
            return next
          })}
          onChange={patch => setItems(previous => previous.map(row => row.key === item.key ? { ...row, ...patch } : row))}
          onRemove={() => setItems(previous => previous.filter(row => row.key !== item.key))} />)}
        <button type="button" className="dr-btn dr-btn--soft" onClick={() => {
          const key = nextKey.current++
          setItems(previous => [...previous, emptyItem(key)]); focusItem(key)
        }}>+ Thêm thuốc</button>
        <label className="dr-rx-field">Ghi chú (không bắt buộc)
          <textarea aria-label="Ghi chú (không bắt buộc)" className="dr-textarea" rows={2} maxLength={2000} value={notes} onChange={e => setNotes(e.target.value)} /></label>
      </fieldset>
      {error && <p role="alert" className="dr-rx-error">{error}</p>}
      <div className="dr-rx-create-actions">
        <button type="button" className="dr-btn dr-btn--soft" disabled={disabled} onClick={reset}>Nhập lại</button>
        <button className="dr-btn dr-btn--primary" disabled={disabled || !verified}>{submitting ? 'Đang lưu…' : 'Kê đơn mới'}</button>
      </div>
    </form>
  </section>
}

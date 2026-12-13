import { useEffect, useState } from 'react'
import type { FormEvent } from 'react'
import { ApiError } from '../api/client'
import { fetchMedicalRecord } from '../api/doctor/medicalRecord'
import {
  createPrescription,
  fetchMedicationAdherence,
  fetchMedicines,
  fetchPrescriptions,
  stopPrescription,
  updatePrescription,
} from '../api/doctor/prescription'
import { errorMessage, useI18n } from '../i18n/context'
import type {
  AppointmentSummary,
  MedicationAdherence,
  MedicineOption,
  Prescription,
  PrescriptionItem,
  PrescriptionItemRequest,
} from '../types/clinical'
import { Chip } from './DoctorUi'
import { getPrescriptionErrorMessage } from './clinicalErrors'
import { currentPrescriptionItems, toItemRequest } from './prescriptionItems'

interface Props {
  patientId: string
}

const DOSE_SLOTS = [
  { key: 'morning', label: 'Sáng', time: '07:30' },
  { key: 'noon', label: 'Trưa', time: '12:00' },
  { key: 'afternoon', label: 'Chiều', time: '17:00' },
  { key: 'evening', label: 'Tối', time: '19:30' },
] as const

function padQty(n: number) {
  if (!Number.isInteger(n)) return String(Number(n.toFixed(1)))
  return n > 0 && n < 10 ? `0${n}` : String(n)
}

function calcTotalQuantity(item: PrescriptionItem): string {
  const rawDosage = Number(item.dosage.trim().replace(',', '.'))
  const perDose = Number.isFinite(rawDosage) && rawDosage > 0 && rawDosage <= 20 ? rawDosage : 1
  return padQty(perDose * item.frequencyPerDay * item.durationDays)
}

function slotsFromScheduleTimes(scheduleTimes: string, frequencyPerDay: number): string[] {
  const raw = scheduleTimes.split(',').map((s) => s.trim())
  const matched = DOSE_SLOTS.filter((slot) => raw.includes(slot.time)).map((s) => s.key)
  if (matched.length > 0) return matched
  return DOSE_SLOTS.slice(0, Math.min(Math.max(1, frequencyPerDay), DOSE_SLOTS.length)).map((s) => s.key)
}

function formatDate(isoDate: string) {
  const parts = isoDate.split('-')
  return parts.length === 3 ? `${parts[2]}/${parts[1]}/${parts[0]}` : isoDate
}

function apptStatusLabel(status: string) {
  if (status === 'Completed') return 'Đã khám'
  if (status === 'Booked') return 'Đã đặt'
  if (status === 'CheckedIn') return 'Đã check-in'
  return status
}

function statusChip(status: string) {
  if (status === 'Active') return <Chip tone="green">Đang dùng</Chip>
  if (status === 'Completed') return <Chip tone="blue">Hoàn thành</Chip>
  return <Chip tone="grey">Đã dừng</Chip>
}

/** Doctor prescription & medication adherence tab (UC-18, UC-19, UC-22). */
export default function PrescriptionTab({ patientId }: Props) {
  const { t } = useI18n()

  const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [adherence, setAdherence] = useState<MedicationAdherence | null>(null)
  const [appointments, setAppointments] = useState<AppointmentSummary[]>([])
  const [medicines, setMedicines] = useState<MedicineOption[]>([])

  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')

  // Mode: 'append' adds/edits a medicine on the selected Active prescription; 'new' creates a new prescription
  const [mode, setMode] = useState<'append' | 'new'>('append')
  const [editingItemId, setEditingItemId] = useState<number | null>(null)
  const [selectedEndDate, setSelectedEndDate] = useState('')

  // New prescription header fields (only used when mode === 'new')
  const [appointmentId, setAppointmentId] = useState('')
  const [diagnosis, setDiagnosis] = useState('')
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10))
  const [endDate, setEndDate] = useState('')

  // Medicine item fields
  const [medicineName, setMedicineName] = useState('')
  const [selectedMedicineId, setSelectedMedicineId] = useState<number | null>(null)
  const [showMedMenu, setShowMedMenu] = useState(false)
  const [activeMedIdx, setActiveMedIdx] = useState(0)
  const [dosage, setDosage] = useState('1')
  const [unit, setUnit] = useState('Viên')
  const [selectedSlots, setSelectedSlots] = useState<string[]>(['morning'])
  const [durationDays, setDurationDays] = useState('30')
  const [instructions, setInstructions] = useState('')

  useEffect(() => {
    Promise.all([
      fetchPrescriptions(patientId),
      fetchMedicationAdherence(patientId),
      fetchMedicalRecord(patientId).catch((err) => {
        if (err instanceof ApiError && err.status === 404) return null
        throw err
      }),
      fetchMedicines().catch(() => [] as MedicineOption[]),
    ])
      .then(([rxList, adh, record, medList]) => {
        setPrescriptions(rxList)
        setAdherence(adh)
        setMedicines(medList)
        const eligible = (record ? record.appointments : []).filter((a) => a.status !== 'Cancelled')
        setAppointments(eligible)

        const activeRx = rxList.find((r) => r.status === 'Active') ?? rxList[0] ?? null
        setSelectedId(activeRx ? activeRx.prescriptionId : null)
        setSelectedEndDate(activeRx?.endDate ?? '')
        setMode(activeRx && activeRx.status === 'Active' ? 'append' : 'new')
        setEditingItemId(null)

        const defaultAppt = eligible.find((a) => a.status === 'Completed') ?? eligible[0]
        if (defaultAppt) {
          setAppointmentId(String(defaultAppt.appointmentId))
        }
        setError('')
      })
      .catch((err) => {
        setError(getPrescriptionErrorMessage(err) ?? errorMessage(t, err))
      })
      .finally(() => {
        setLoading(false)
      })
  }, [patientId, t])

  const selectedRx = prescriptions.find((p) => p.prescriptionId === selectedId) ?? null
  const currentItems = currentPrescriptionItems(selectedRx?.items ?? [])
  const historicalItems = (selectedRx?.items ?? []).filter((item) => item.current === false)

  function clearMedicineForm() {
    setEditingItemId(null)
    setMedicineName('')
    setSelectedMedicineId(null)
    setDosage('1')
    setUnit('Viên')
    setSelectedSlots(['morning'])
    setDurationDays('30')
    setInstructions('')
  }

  // Open edit mode for an existing medicine item on the active prescription
  function startEditItem(item: PrescriptionItem) {
    setMode('append')
    setEditingItemId(item.itemId)
    setMedicineName(item.medicineName)
    const catalogItem = medicines.find((medicine) => medicine.medicineId === item.medicineId)
    setSelectedMedicineId(catalogItem?.medicineId ?? null)
    if (catalogItem) setMedicineName(catalogItem.displayName)
    setDosage(item.dosage)
    setUnit(item.unit)
    setSelectedSlots(slotsFromScheduleTimes(item.scheduleTimes, item.frequencyPerDay))
    setDurationDays(String(item.durationDays))
    setInstructions(item.instructions ?? '')
    setError('')
    setSuccess('')
  }

  // Toggle morning/noon/afternoon/evening dose time slot
  function toggleSlot(key: string) {
    setSelectedSlots((prev) =>
      prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key],
    )
  }

  async function refreshAdherence() {
    try {
      const adh = await fetchMedicationAdherence(patientId)
      setAdherence(adh)
    } catch {
      // ignore adherence refresh error
    }
  }

  // Submit handler: create new prescription, append medicine, or update edited item
  async function handleAddMedicine(e: FormEvent) {
    e.preventDefault()
    setError('')
    setSuccess('')

    const cleanName = medicineName.trim()
    const cleanDosage = dosage.trim()
    const cleanUnit = unit.trim() || 'Viên'
    const activeSlots = DOSE_SLOTS.filter((s) => selectedSlots.includes(s.key))
    const cleanTimes = activeSlots.map((s) => s.time).join(',')
    const cleanInstructions = instructions.trim()

    if (cleanName === '') {
      setError('Vui lòng chọn thuốc từ danh mục.')
      return
    }
    if (!matchedMedicine) {
      setError('Vui lòng chọn thuốc hợp lệ từ danh mục.')
      return
    }
    if (cleanDosage === '') {
      setError('Vui lòng nhập liều dùng.')
      return
    }
    if (!/\p{L}/u.test(cleanUnit)) {
      setError('Đơn vị tính phải chứa chữ cái hợp lệ (VD: Viên, Ống, Tuýp).')
      return
    }
    if (activeSlots.length === 0) {
      setError('Vui lòng chọn ít nhất một thời điểm uống thuốc.')
      return
    }
    if (cleanInstructions === '') {
      setError('Vui lòng nhập hướng dẫn sử dụng thuốc.')
      return
    }
    if (cleanInstructions.length > 2000) {
      setError('Hướng dẫn sử dụng không được vượt quá 2000 ký tự.')
      return
    }
    if (!/\p{L}/u.test(cleanInstructions)) {
      setError('Hướng dẫn sử dụng phải chứa chữ cái hợp lệ.')
      return
    }

    const parsedDays = Number(durationDays)
    if (!Number.isInteger(parsedDays) || parsedDays < 1 || parsedDays > 90) {
      setError('Số ngày dùng phải nằm trong khoảng 1 – 90 ngày (theo Thông tư 26/2025/TT-BYT).')
      return
    }

    // The backend checks overlap with other prescriptions; only check the current draft here.
    const duplicateInDraft = mode === 'append' && currentItems.some(
      (item) => item.itemId !== editingItemId
        && item.medicineId === matchedMedicine.medicineId,
    )
    if (duplicateInDraft) {
      setError(`Thuốc "${cleanName}" đã có trong đơn này.`)
      return
    }

    const newItem: PrescriptionItemRequest = {
      medicineId: matchedMedicine.medicineId,
      medicineName: cleanName,
      dosage: cleanDosage,
      unit: cleanUnit,
      frequencyPerDay: activeSlots.length,
      scheduleTimes: cleanTimes,
      durationDays: parsedDays,
      instructions: cleanInstructions,
    }

    setSaving(true)

    try {
      if (mode === 'append' && selectedRx && selectedRx.status === 'Active') {
        const nextItems: PrescriptionItemRequest[] = editingItemId
          ? currentItems.map((item) => (item.itemId === editingItemId ? newItem : toItemRequest(item)))
          : [...currentItems.map((item) => toItemRequest(item)), newItem]

        const updated = await updatePrescription(selectedRx.prescriptionId, {
          diagnosis: selectedRx.diagnosis,
          startDate: selectedRx.startDate,
          endDate: selectedEndDate || null,
          notes: selectedRx.notes,
          items: nextItems,
        })
        setPrescriptions(prescriptions.map((p) => (p.prescriptionId === updated.prescriptionId ? updated : p)))
        setSuccess(editingItemId ? 'Đã cập nhật thuốc trong đơn.' : 'Đã thêm thuốc vào đơn đang dùng.')
      } else {
        if (appointmentId.trim() === '') {
          setError('Vui lòng chọn hoặc nhập mã buổi khám.')
          setSaving(false)
          return
        }
        const created = await createPrescription({
          patientId: Number(patientId),
          appointmentId: Number(appointmentId),
          diagnosis: diagnosis.trim() || null,
          startDate,
          endDate: endDate || null,
          notes: null,
          items: [newItem],
        })
        setPrescriptions([created, ...prescriptions])
        setSelectedId(created.prescriptionId)
        setSelectedEndDate(created.endDate ?? '')
        setMode('append')
        setSuccess('Đã tạo đơn thuốc mới và sinh lịch uống thuốc.')
      }

      clearMedicineForm()
      await refreshAdherence()
    } catch (err) {
      setError(getPrescriptionErrorMessage(err) ?? errorMessage(t, err))
    } finally {
      setSaving(false)
    }
  }

  // Remove a single medicine from the active prescription (UC-19)
  async function handleRemoveItem(itemToRemove: PrescriptionItem) {
    if (!selectedRx || selectedRx.status !== 'Active') return
    setError('')
    setSuccess('')

    if (currentItems.length <= 1) {
      setError('Đơn thuốc phải có ít nhất 1 thuốc. Hãy bấm "Dừng đơn" nếu muốn hủy toàn bộ đơn này.')
      return
    }

    setSaving(true)
    try {
      const remaining = currentItems
        .filter((item) => item.itemId !== itemToRemove.itemId)
        .map((item) => toItemRequest(item))
      const updated = await updatePrescription(selectedRx.prescriptionId, {
        diagnosis: selectedRx.diagnosis,
        startDate: selectedRx.startDate,
        endDate: selectedEndDate || null,
        notes: selectedRx.notes,
        items: remaining,
      })
      setPrescriptions(prescriptions.map((p) => (p.prescriptionId === updated.prescriptionId ? updated : p)))
      if (editingItemId === itemToRemove.itemId) {
        clearMedicineForm()
      }
      setSuccess(`Đã bỏ thuốc "${itemToRemove.medicineName}" khỏi đơn.`)
      await refreshAdherence()
    } catch (err) {
      setError(getPrescriptionErrorMessage(err) ?? errorMessage(t, err))
    } finally {
      setSaving(false)
    }
  }

  // Stop the active prescription and cancel all future pending doses (UC-19)
  async function handleStopPrescription(rx: Prescription) {
    setError('')
    setSuccess('')
    try {
      const stopped = await stopPrescription(rx.prescriptionId)
      setPrescriptions(prescriptions.map((p) => (p.prescriptionId === stopped.prescriptionId ? stopped : p)))
      clearMedicineForm()
      setMode('new')
      setSuccess('Đã dừng đơn thuốc và hủy các liều chưa uống trong tương lai.')
      await refreshAdherence()
    } catch (err) {
      setError(getPrescriptionErrorMessage(err) ?? errorMessage(t, err))
    }
  }

  if (loading) {
    return <div className="dr-card dr-section">Đang tải đơn thuốc...</div>
  }

  const canEditSelected = Boolean(selectedRx && selectedRx.status === 'Active')
  const matchedMedicine = medicines.find((m) => m.medicineId === selectedMedicineId) ?? null
  const medQuery = medicineName.trim().toLowerCase()
  const filteredMedicines = medicines
    .filter(
      (m) =>
        medQuery === '' ||
        m.displayName.toLowerCase().includes(medQuery) ||
        m.innName.toLowerCase().includes(medQuery) ||
        (m.brandName?.toLowerCase().includes(medQuery) ?? false),
    )
    .slice(0, 8)

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {error && <div role="alert" className="dr-card dr-section dr-msg dr-msg--err">{error}</div>}
      {success && <div className="dr-card dr-section dr-msg dr-msg--ok">{success}</div>}

      <div className="dr-cols dr-cols--rx">
        {/* Left column: Selected prescription + history + adherence */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
          {selectedRx ? (
            <div className="dr-card dr-section">
              <div className="dr-section__head">
                <h3>Đơn thuốc {formatDate(selectedRx.startDate)}</h3>
                <div className="dr-actions">
                  {statusChip(selectedRx.status)}
                  {canEditSelected && (
                    <button type="button" className="dr-btn dr-btn--danger" disabled={saving}
                      onClick={() => handleStopPrescription(selectedRx)}>
                      Dừng đơn
                    </button>
                  )}
                </div>
              </div>

              <div className="dr-table-wrap">
                <table className="dr-table">
                  <thead>
                    <tr>
                      <th>Thuốc điều trị &amp; Cách dùng</th>
                      <th className="dr-table__right">Số lượng</th>
                      {canEditSelected && <th className="dr-table__right">Thao tác</th>}
                    </tr>
                  </thead>
                  <tbody>
                    {currentItems.map((item, idx) => (
                      <tr key={item.itemId}>
                        <td>
                          <div><strong>{idx + 1}. {item.medicineName}</strong></div>
                          <div style={{ fontSize: 13, color: 'var(--dr-sub)', marginTop: 4, lineHeight: 1.45 }}>
                            {item.dosage} {item.unit}/lần · {padQty(item.frequencyPerDay)} lần/ngày ({item.scheduleTimes}) · {padQty(item.durationDays)} ngày
                            {item.instructions?.trim() ? ` — ${item.instructions}` : ''}
                          </div>
                        </td>
                        <td className="dr-table__right dr-nowrap">
                          <strong>× {calcTotalQuantity(item)} {item.unit}</strong>
                        </td>
                        {canEditSelected && (
                          <td className="dr-table__right dr-nowrap">
                            <div style={{ display: 'inline-flex', gap: 6 }}>
                              <button type="button" className="dr-btn dr-btn--soft dr-btn--sm" disabled={saving}
                                onClick={() => startEditItem(item)}>
                                Sửa
                              </button>
                              <button type="button" className="dr-btn dr-btn--soft dr-btn--sm" disabled={saving}
                                onClick={() => handleRemoveItem(item)}>
                                Bỏ
                              </button>
                            </div>
                          </td>
                        )}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {historicalItems.length > 0 && (
                <details>
                  <summary>Thuốc đã thay thế hoặc bỏ ({historicalItems.length})</summary>
                  <ul>
                    {historicalItems.map((item) => (
                      <li key={item.itemId}>{item.medicineName} — {item.dosage} {item.unit}/lần · {item.scheduleTimes} · {item.durationDays} ngày</li>
                    ))}
                  </ul>
                </details>
              )}

              {(selectedRx.diagnosis || selectedRx.endDate) && (
                <p className="dr-foot">
                  {selectedRx.diagnosis && (
                    <span className="dr-rx-diagnosis">Chẩn đoán: {selectedRx.diagnosis}.</span>
                  )}
                  {selectedRx.endDate ? `${selectedRx.diagnosis ? ' ' : ''}Hiệu lực đến ${formatDate(selectedRx.endDate)}.` : ''}
                </p>
              )}
            </div>
          ) : (
            <div className="dr-card dr-section dr-empty">
              Bệnh nhân chưa có đơn thuốc nào. Tạo đơn mới ở khung bên phải.
            </div>
          )}

          {/* Switch between prescriptions if more than 1 */}
          {prescriptions.length > 1 && (
            <div className="dr-card dr-section">
              <h3>Các đơn thuốc ({prescriptions.length})</h3>
              <div className="dr-filters">
                {prescriptions.map((p) => (
                  <button key={p.prescriptionId} type="button"
                    className={`dr-pill ${p.prescriptionId === selectedId ? 'dr-pill--on' : ''}`}
                    onClick={() => {
                      setSelectedId(p.prescriptionId)
                      setSelectedEndDate(p.endDate ?? '')
                      clearMedicineForm()
                      setEditingItemId(null)
                      setMode(p.status === 'Active' ? 'append' : 'new')
                    }}>
                    #{p.prescriptionId} · {formatDate(p.startDate)} ({p.status === 'Active' ? 'Đang dùng' : 'Đã dừng'})
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Medication adherence summary (UC-22) */}
          {adherence && (
            <div className="dr-card dr-section">
              <div className="dr-section__head">
                <h3>Thống kê tuân thủ uống thuốc (30 ngày gần nhất)</h3>
                <Chip tone={adherence.adherenceRate >= 80 ? 'green' : 'amber'}>
                  {adherence.adherenceRate}% tuân thủ
                </Chip>
              </div>
              <div className="dr-tiles">
                <div className="dr-tile">
                  <div><small>Tổng số liều</small><strong>{adherence.totalDoses}</strong></div>
                </div>
                <div className="dr-tile">
                  <div><small>Đã uống (Taken)</small><strong style={{ color: '#16875a' }}>{adherence.takenDoses}</strong></div>
                </div>
                <div className="dr-tile">
                  <div><small>Bỏ lỡ (Missed)</small><strong style={{ color: '#c0392b' }}>{adherence.missedDoses}</strong></div>
                </div>
                <div className="dr-tile">
                  <div><small>Chờ uống (Pending)</small><strong>{adherence.pendingDoses}</strong></div>
                </div>
              </div>
            </div>
          )}
        </div>

        {/* Right column: Add/Edit medicine or New prescription form */}
        <form className="dr-card dr-section" onSubmit={handleAddMedicine} noValidate>
          <div className="dr-section__head">
            <h3>
              {editingItemId
                ? 'Sửa thuốc trong đơn'
                : mode === 'append'
                  ? 'Thêm thuốc vào đơn'
                  : 'Kê đơn thuốc mới'}
            </h3>
            {canEditSelected && !editingItemId && (
              <button type="button" className="dr-btn dr-btn--soft"
                onClick={() => setMode(mode === 'append' ? 'new' : 'append')}>
                {mode === 'append' ? '+ Đơn mới' : 'Thêm vào đơn hiện tại'}
              </button>
            )}
          </div>

          {mode === 'append' && selectedRx && (
            <div className="dr-field">
              <label className="dr-label" htmlFor="rx-existing-end">Hiệu lực đến (nếu có)</label>
              <input id="rx-existing-end" type="date" className="dr-input" value={selectedEndDate}
                min={selectedRx.startDate} onChange={(event) => setSelectedEndDate(event.target.value)} />
            </div>
          )}

          {mode === 'new' && !editingItemId && (
            <>
              <div className="dr-field">
                <label className="dr-label" htmlFor="rx-appt">Buổi khám *</label>
                {appointments.length > 0 ? (
                  <select id="rx-appt" className="dr-input" value={appointmentId}
                    onChange={(e) => setAppointmentId(e.target.value)} required>
                    <option value="">Chọn buổi khám</option>
                    {appointments.map((a) => (
                      <option key={a.appointmentId} value={a.appointmentId}>
                        #{a.appointmentId} · {formatDate(a.scheduledStart.slice(0, 10))} ({apptStatusLabel(a.status)})
                      </option>
                    ))}
                  </select>
                ) : (
                  <input id="rx-appt" type="number" className="dr-input" value={appointmentId}
                    onChange={(e) => setAppointmentId(e.target.value)} placeholder="Nhập mã buổi khám" required />
                )}
              </div>

              <div className="dr-field">
                <label className="dr-label" htmlFor="rx-diag">Chẩn đoán</label>
                <input id="rx-diag" className="dr-input" value={diagnosis}
                  onChange={(e) => setDiagnosis(e.target.value)} placeholder="VD: Tăng huyết áp, tiểu đường type 2" />
              </div>

              <div className="dr-form-grid">
                <div className="dr-field">
                  <label className="dr-label" htmlFor="rx-start">Ngày bắt đầu *</label>
                  <input id="rx-start" type="date" className="dr-input" value={startDate}
                    onChange={(e) => setStartDate(e.target.value)} required />
                </div>
                <div className="dr-field">
                  <label className="dr-label" htmlFor="rx-end">Hiệu lực đến</label>
                  <input id="rx-end" type="date" className="dr-input" value={endDate}
                    onChange={(e) => setEndDate(e.target.value)} />
                </div>
              </div>
            </>
          )}

          {/* Medicine name input with catalog autocomplete & keyboard navigation */}
          <div className="dr-field dr-ac">
            <label className="dr-label" htmlFor="rx-med">Tên thuốc *</label>
            <input
              id="rx-med"
              className="dr-input"
              autoComplete="off"
              value={medicineName}
              onFocus={() => {
                setShowMedMenu(true)
                setActiveMedIdx(0)
              }}
              onBlur={() => setShowMedMenu(false)}
              onChange={(e) => {
                setMedicineName(e.target.value)
                setSelectedMedicineId(null)
                setShowMedMenu(true)
                setActiveMedIdx(0)
              }}
              // Keyboard navigation: ArrowDown/ArrowUp to move highlight, Enter to pick
              onKeyDown={(e) => {
                if (filteredMedicines.length === 0) return
                if (e.key === 'ArrowDown') {
                  e.preventDefault()
                  setShowMedMenu(true)
                  setActiveMedIdx((i) => (i + 1) % filteredMedicines.length)
                } else if (e.key === 'ArrowUp') {
                  e.preventDefault()
                  setShowMedMenu(true)
                  setActiveMedIdx((i) => (i - 1 + filteredMedicines.length) % filteredMedicines.length)
                } else if (e.key === 'Enter' && showMedMenu) {
                  const picked = filteredMedicines[Math.min(activeMedIdx, filteredMedicines.length - 1)]
                  if (picked) {
                    e.preventDefault()
                    setMedicineName(picked.displayName)
                    setSelectedMedicineId(picked.medicineId)
                    setUnit(picked.defaultUnit)
                    setShowMedMenu(false)
                  }
                }
              }}
              placeholder="VD: Paracetamol 500mg hoặc Paracetamol (Hapacol) 500mg"
              required
            />
            {showMedMenu && (
              <div className="dr-ac__menu">
                {filteredMedicines.length > 0 ? (
                  filteredMedicines.map((m, idx) => (
                    <button
                      key={m.medicineId}
                      type="button"
                      className={`dr-ac__item${idx === activeMedIdx ? ' dr-ac__item--on' : ''}`}
                      onMouseEnter={() => setActiveMedIdx(idx)}
                      // Use onMouseDown + preventDefault so clicking an option fires before input onBlur closes the menu
                      onMouseDown={(e) => {
                        e.preventDefault()
                        setMedicineName(m.displayName)
                        setSelectedMedicineId(m.medicineId)
                        setUnit(m.defaultUnit)
                        setShowMedMenu(false)
                      }}
                    >
                      <strong>{m.displayName}</strong>
                      <small>{m.route} · {m.defaultUnit}</small>
                    </button>
                  ))
                ) : (
                  <div className="dr-ac__item" style={{ cursor: 'default', color: 'var(--dr-sub)' }}>
                    Không tìm thấy thuốc phù hợp trong danh mục.
                  </div>
                )}
              </div>
            )}
          </div>

          <div className="dr-form-grid">
            <div className="dr-field">
              <label className="dr-label" htmlFor="rx-dosage">Liều mỗi lần *</label>
              <input id="rx-dosage" className="dr-input" value={dosage}
                onChange={(e) => setDosage(e.target.value)} placeholder="VD: 1" required />
            </div>
            <div className="dr-field">
              <label className="dr-label" htmlFor="rx-unit">Đơn vị *</label>
              <input id="rx-unit" className="dr-input" value={unit} disabled readOnly />
            </div>
          </div>

          <div className="dr-field">
            <label className="dr-label" htmlFor="rx-days">Số ngày dùng (tối đa 90) *</label>
            <input id="rx-days" type="number" min={1} max={90} className="dr-input" value={durationDays}
              onChange={(e) => setDurationDays(e.target.value)} required />
          </div>

          <div className="dr-field">
            <label className="dr-label">Thời điểm uống *</label>
            <div className="dr-filters">
              {DOSE_SLOTS.map((slot) => {
                const on = selectedSlots.includes(slot.key)
                return (
                  <button
                    key={slot.key}
                    type="button"
                    className={`dr-pill${on ? ' dr-pill--on' : ''}`}
                    onClick={() => toggleSlot(slot.key)}
                  >
                    {on ? '✓ ' : ''}{slot.label} ({slot.time})
                  </button>
                )
              })}
            </div>
            <p className="dr-foot">
              {selectedSlots.length > 0
                ? `${selectedSlots.length} lần/ngày · Nhắc lúc: ${DOSE_SLOTS.filter((s) => selectedSlots.includes(s.key)).map((s) => s.time).join(', ')}`
                : 'Chọn ít nhất 1 buổi uống thuốc.'}
            </p>
          </div>

          <div className="dr-field">
            <label className="dr-label" htmlFor="rx-inst">Hướng dẫn *</label>
            <input id="rx-inst" className="dr-input" value={instructions}
              onChange={(e) => setInstructions(e.target.value)} placeholder="VD: Uống sau ăn sáng" required />
          </div>

          {editingItemId ? (
            <div className="dr-actions">
              <button type="submit" className="dr-btn" style={{ flex: 1, height: 42 }} disabled={saving}>
                {saving ? 'Đang lưu...' : 'Cập nhật thuốc'}
              </button>
              <button type="button" className="dr-btn dr-btn--soft" style={{ height: 42 }}
                disabled={saving} onClick={clearMedicineForm}>
                Hủy
              </button>
            </div>
          ) : (
            <button type="submit" className="dr-btn dr-btn--block" disabled={saving}>
              {saving ? 'Đang lưu...' : mode === 'append' ? '+ Thêm vào đơn' : '+ Tạo đơn thuốc'}
            </button>
          )}
        </form>
      </div>
    </div>
  )
}

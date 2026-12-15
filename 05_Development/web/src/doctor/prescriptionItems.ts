import { ApiError } from '../api/client'
import type { MedicineOption, PrescriptionItem, PrescriptionItemRequest, CreatePrescriptionRequest } from '../types/clinical'
import { getPrescriptionEndDate } from './prescriptionView'

export function currentPrescriptionItems(items: PrescriptionItem[]): PrescriptionItem[] {
  return items.filter((item) => item.current !== false)
}

export function toItemRequest(item: PrescriptionItem, replacement?: MedicineOption): PrescriptionItemRequest {
  const medicineId = replacement?.medicineId ?? item.medicineId
  if (!medicineId || !Number.isInteger(medicineId) || medicineId < 1) {
    throw new Error(`Vui lòng chọn lại thuốc "${item.medicineName}" từ danh mục trước khi lưu.`)
  }
  return {
    medicineId,
    medicineName: replacement?.displayName ?? item.medicineName,
    dosage: item.dosage,
    unit: item.unit,
    frequencyPerDay: item.frequencyPerDay,
    scheduleTimes: item.scheduleTimes,
    durationDays: item.durationDays,
    instructions: item.instructions?.trim() || 'Theo chỉ định bác sĩ',
  }
}

export interface PrescriptionItemDraft {
  key: number
  itemId?: number
  medicineId: number | null
  medicineName: string
  dosage: string
  unit: string
  scheduleTimes: string
  durationDays: string
  instructions: string
}

export class PrescriptionItemDraftError extends Error {
  readonly itemKey: number
  readonly field: keyof PrescriptionItemDraft

  constructor(itemKey: number, cause: unknown, field: keyof PrescriptionItemDraft) {
    super(cause instanceof Error ? cause.message : 'Vui lòng kiểm tra thuốc.', { cause })
    this.itemKey = itemKey
    this.field = field
  }
}

export function buildPrescriptionCreate(
  header: { patientId: number; diagnosis: string; startDate: string; notes?: string | null },
  items: PrescriptionItemDraft[],
): CreatePrescriptionRequest {
  if (!header.diagnosis.trim()) throw new Error('Vui lòng nhập chẩn đoán.')
  if (!header.startDate) throw new Error('Vui lòng chọn ngày bắt đầu.')
  if (items.length === 0) throw new Error('Đơn thuốc phải có ít nhất một thuốc.')
  const seen = new Set<number>()
  const requests = items.map(item => {
    let field: keyof PrescriptionItemDraft = 'medicineId'
    try {
      const medicine = { medicineId: item.medicineId, displayName: item.medicineName }
      if (!Number.isInteger(item.medicineId) || !item.medicineId || item.medicineId < 1) throw new Error(`Vui lòng chọn lại thuốc "${item.medicineName || 'chưa chọn'}" từ danh mục.`)
      if (seen.has(item.medicineId!)) throw new ApiError(409, 'DUPLICATE_MEDICINE')
      seen.add(item.medicineId!)
      field = 'dosage'
      if (!item.dosage.trim()) throw new Error('Vui lòng nhập liều mỗi lần.')
      field = 'unit'
      if (!/\p{L}/u.test(item.unit)) throw new Error('Đơn vị phải chứa chữ cái, ví dụ mg hoặc Viên.')
      field = 'instructions'
      if (!/\p{L}/u.test(item.instructions)) throw new Error('Vui lòng nhập hướng dẫn dùng thuốc hợp lệ.')
      field = 'scheduleTimes'
      const times = item.scheduleTimes.split(',').map(time => time.trim()).sort()
      if (times.length > 12 || times.some(time => !/^([01]\d|2[0-3]):[0-5]\d$/.test(time))
        || new Set(times).size !== times.length) {
        throw new Error('Giờ uống phải đúng HH:mm, không trùng nhau và tối đa 12 lần/ngày.')
      }
      const days = Number(item.durationDays)
      field = 'durationDays'
      if (!Number.isInteger(days) || days < 1 || days > 90) {
        throw new Error('Số ngày dùng phải là số nguyên từ 1 đến 90.')
      }
      return {
        medicineId: item.medicineId!, medicineName: medicine.displayName,
        dosage: item.dosage.trim(), unit: item.unit.trim(), frequencyPerDay: times.length,
        scheduleTimes: times.join(','), durationDays: days, instructions: item.instructions.trim(),
      }
    } catch (err) {
      throw new PrescriptionItemDraftError(item.key, err, field)
    }
  })
  return {
    patientId: header.patientId, diagnosis: header.diagnosis.trim(), startDate: header.startDate,
    endDate: getPrescriptionEndDate(header.startDate, requests.map(item => item.durationDays)),
    notes: header.notes?.trim() || null, items: requests,
  }
}

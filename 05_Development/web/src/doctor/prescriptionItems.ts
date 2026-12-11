import type { MedicineOption, PrescriptionItem, PrescriptionItemRequest } from '../types/clinical'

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

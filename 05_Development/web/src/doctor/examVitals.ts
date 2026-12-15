// Vital signs typed in at the visit (DR_KetQuaKham). Ranges match the back end's ExamVitals checks.

export type VitalField = 'systolicBp' | 'diastolicBp' | 'heartRate' | 'temperature' | 'spo2'

export interface VitalSpec {
  field: VitalField
  label: string
  unit: string
  min: number
  max: number
  integer: boolean
}

export const VITAL_FIELDS: VitalSpec[] = [
  { field: 'systolicBp', label: 'HA tâm thu', unit: 'mmHg', min: 50, max: 260, integer: true },
  { field: 'diastolicBp', label: 'HA tâm trương', unit: 'mmHg', min: 30, max: 160, integer: true },
  { field: 'heartRate', label: 'Mạch', unit: 'bpm', min: 20, max: 250, integer: true },
  { field: 'temperature', label: 'Nhiệt độ', unit: '°C', min: 30, max: 45, integer: false },
  { field: 'spo2', label: 'SpO2', unit: '%', min: 50, max: 100, integer: false },
]

export type VitalErrors = Partial<Record<VitalField, string>>

/** The number typed in, or null when the field is empty or not a number. */
export function vitalNumber(text: string): number | null {
  const value = Number(text.trim().replace(',', '.'))
  return text.trim() === '' || Number.isNaN(value) ? null : value
}

/**
 * One message per wrong field. An empty field is allowed (not measured).
 * `unreadable` holds fields where the browser could not read the typed text as a number
 * (a number input then reports an empty value, which must not pass as "not measured").
 */
export function vitalErrors(values: Record<VitalField, string>, unreadable: ReadonlySet<VitalField>): VitalErrors {
  const errors: VitalErrors = {}
  for (const spec of VITAL_FIELDS) {
    const text = values[spec.field]
    if (unreadable.has(spec.field)) {
      errors[spec.field] = `${spec.label} phải là số.`
      continue
    }
    if (text.trim() === '') continue
    const value = vitalNumber(text)
    if (value === null) errors[spec.field] = `${spec.label} phải là số.`
    else if (spec.integer && !Number.isInteger(value)) errors[spec.field] = `${spec.label} phải là số nguyên.`
    else if (value < spec.min || value > spec.max) {
      errors[spec.field] = `${spec.label} phải từ ${spec.min} đến ${spec.max} ${spec.unit}.`
    }
  }
  const systolic = vitalNumber(values.systolicBp)
  const diastolic = vitalNumber(values.diastolicBp)
  if (!errors.systolicBp && !errors.diastolicBp && systolic !== null && diastolic !== null && systolic <= diastolic) {
    errors.diastolicBp = 'HA tâm trương phải nhỏ hơn HA tâm thu.'
  }
  return errors
}

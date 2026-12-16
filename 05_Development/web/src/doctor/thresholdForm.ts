// Checks of the threshold form (DR_CauHinhNguong). The back end checks the same rules again.

export type ThresholdField = 'heartRateLow' | 'heartRateHigh' | 'spo2Low'

export const DEFAULT_THRESHOLDS: Record<ThresholdField, number> = { heartRateLow: 60, heartRateHigh: 100, spo2Low: 90 }

export const THRESHOLD_FIELDS: { key: ThresholdField; label: string; unit: string; min: number; max: number; help: string }[] = [
  {
    key: 'heartRateLow',
    label: 'Cảnh báo nhịp tim thấp',
    unit: 'bpm',
    min: 30,
    max: 100,
    help: 'Nhịp tim dưới mức này được coi là thấp và báo cảnh báo.',
  },
  {
    key: 'heartRateHigh',
    label: 'Cảnh báo nhịp tim cao',
    unit: 'bpm',
    min: 60,
    max: 220,
    help: 'Nhịp tim trên mức này được coi là cao và báo cảnh báo.',
  },
  {
    key: 'spo2Low',
    label: 'Cảnh báo SpO₂ thấp',
    unit: '%',
    min: 70,
    max: 99,
    help: 'SpO₂ dưới mức này được coi là thấp và báo cảnh báo.',
  },
]

/** Problem of each field, keyed by field; empty when the form can be saved. */
export function thresholdErrors(values: Record<ThresholdField, string>): Partial<Record<ThresholdField, string>> {
  const errors: Partial<Record<ThresholdField, string>> = {}
  const numbers: Partial<Record<ThresholdField, number>> = {}
  for (const field of THRESHOLD_FIELDS) {
    const text = values[field.key].trim()
    const n = Number(text)
    if (text === '' || !Number.isFinite(n)) errors[field.key] = `${field.label}: cần nhập một số.`
    else if (!Number.isInteger(n)) errors[field.key] = `${field.label}: phải là số nguyên.`
    else if (n < field.min || n > field.max)
      errors[field.key] = `${field.label}: phải từ ${String(field.min)} đến ${String(field.max)} ${field.unit}.`
    else numbers[field.key] = n
  }
  const { heartRateLow: low, heartRateHigh: high } = numbers
  if (low !== undefined && high !== undefined && low >= high) {
    errors.heartRateHigh = 'Ngưỡng nhịp tim cao phải lớn hơn ngưỡng nhịp tim thấp.'
  }
  return errors
}

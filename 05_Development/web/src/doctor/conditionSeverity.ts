/** Display legacy English codes without changing the stored condition severity. */
export function conditionSeverityLabel(value: string | null | undefined): string {
  switch (value?.trim().toLowerCase()) {
    case 'mild': return 'Nhẹ'
    case 'moderate': return 'Vừa'
    case 'severe': return 'Nặng'
    default: return value?.trim() || 'Chưa ghi nhận'
  }
}

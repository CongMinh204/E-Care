import type { MedicationDose, Prescription } from '../api/common/medication'

/** Display lateness without changing the persisted Pending status or adherence totals. */
export function medicationDoseLabel(dose: MedicationDose, now: string) {
  if (dose.status === 'Taken') return 'Đã uống'
  if (dose.status === 'Missed') return 'Bỏ lỡ'
  const scheduled = Date.parse(dose.scheduledAt + '+07:00')
  const current = Date.parse(now + '+07:00')
  return dose.scheduledAt.slice(0, 10) === now.slice(0, 10) && current - scheduled >= 30 * 60000
    ? 'Quá giờ, chưa xác nhận' : 'Chờ uống'
}

export function prescriptionEndDate(order: Prescription) {
  if (order.endDate) return order.endDate
  const days = Math.max(1, ...order.items.filter(item => item.current).map(item => item.durationDays))
  return new Date(Date.parse(order.startDate) + (days - 1) * 86400000).toISOString().slice(0, 10)
}

export function isOngoingPrescription(order: Prescription, today: string) {
  return order.status === 'Active' && prescriptionEndDate(order) >= today
}

/** Keep closed-course history out of the current schedule without removing any dose records. */
export function partitionMedicationSchedule(doses: MedicationDose[], orders: Prescription[], today: string, yesterday: string) {
  const courses = new Map(orders.map(order => [order.prescriptionId, order]))
  function isCurrent(dose: MedicationDose) {
    const order = dose.prescriptionId == null ? undefined : courses.get(dose.prescriptionId)
    return !!order && isOngoingPrescription(order, today) && order.startDate <= today
  }
  const current = doses.filter(isCurrent)
  return {
    today: current.filter(dose => dose.scheduledAt.slice(0, 10) === today),
    yesterdayMissed: current.filter(dose => dose.scheduledAt.slice(0, 10) === yesterday && dose.status === 'Missed'),
    history: doses.filter(dose => !isCurrent(dose) && dose.status !== 'Pending').map(dose => {
      const order = dose.prescriptionId == null ? undefined : courses.get(dose.prescriptionId)
      return { dose, courseLabel: !order ? 'Chưa xác định đơn thuốc' : order.status === 'Cancelled' ? 'Đã dừng' : 'Đã kết thúc' }
    }),
  }
}

import { ApiError } from '../api/client'

/** Module-local messages; unrelated errors keep the existing application fallback. */
export function getPrescriptionErrorMessage(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null
  switch (err.code) {
    case 'DUPLICATE_MEDICINE':
      return 'Đơn thuốc có thuốc bị trùng. Vui lòng kiểm tra lại danh sách thuốc.'
    case 'MEDICINE_NOT_AVAILABLE':
      return 'Thuốc không còn trong danh mục được phép kê. Vui lòng chọn lại.'
    case 'PRESCRIPTION_MEDICINE_UNRESOLVED':
      return 'Có thuốc cũ chưa xác định trong đơn đang dùng cùng thời gian. Hãy chọn lại thuốc từ danh mục ở đơn đó trước.'
    case 'PRESCRIPTION_END_DATE_TOO_EARLY':
      return 'Hiệu lực đến phải bằng hoặc sau ngày dùng cuối của tất cả thuốc trong đơn.'
    case 'MEDICINE_ALREADY_PRESCRIBED':
      return 'Thuốc đã có trong một đơn đang dùng khác của bệnh nhân.'
    case 'PRESCRIPTION_NOT_ACTIVE':
      return 'Đơn thuốc không còn ở trạng thái đang dùng, không thể sửa hoặc dừng lại.'
    case 'PRESCRIPTION_DIAGNOSIS_LOCKED':
      return 'Chẩn đoán của đơn thuốc không được thay đổi tại đây.'
    case 'PRESCRIPTION_START_DATE_LOCKED':
      return 'Đơn đã bắt đầu hoặc đã có cữ đã uống/bỏ lỡ, không thể đổi ngày bắt đầu.'
    case 'PRESCRIPTION_ITEM_LOCKED':
      return 'Tên thuốc và đơn vị của thuốc đã kê không được thay đổi. Hãy tải lại đơn để kiểm tra.'
    case 'APPOINTMENT_CANCELLED':
      return 'Buổi khám đã bị hủy, không thể kê đơn thuốc.'
    case 'APPOINTMENT_NOT_READY_FOR_PRESCRIPTION':
      return 'Cần check-in hoặc hoàn tất buổi khám trước khi kê đơn thuốc.'
    case 'CONFLICT':
      return 'Không thể thực hiện thao tác với trạng thái dữ liệu hiện tại.'
    default:
      return null
  }
}

export function getMedicalRecordErrorMessage(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null
  switch (err.code) {
    case 'DUPLICATE_CHRONIC_CONDITION':
      return 'Bệnh mạn tính này đang được theo dõi rồi.'
    case 'CONFLICT':
      return 'Không thể thực hiện thao tác với trạng thái dữ liệu hiện tại.'
    default:
      return null
  }
}

export function getReviewErrorMessage(error: unknown): string | null {
  if (!(error instanceof ApiError)) return null
  if (error.code === 'REVIEW_CHANGED') return 'Ghim đã thay đổi hoặc đã sang ngày mới. Vui lòng kiểm tra lại danh sách.'
  if (error.code === 'REVIEW_VISIT_CHANGED') return 'Lần khám đã thay đổi. Vui lòng kiểm tra lại hồ sơ trước khi ghim.'
  return null
}

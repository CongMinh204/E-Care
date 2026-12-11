import { ApiError } from '../api/client'

/** Module-local messages; unrelated errors keep the existing application fallback. */
export function getPrescriptionErrorMessage(err: unknown): string | null {
  if (!(err instanceof ApiError)) return null
  switch (err.code) {
    case 'DUPLICATE_MEDICINE':
      return 'Đơn thuốc có thuốc bị trùng. Vui lòng kiểm tra lại danh sách thuốc.'
    case 'MEDICINE_ALREADY_PRESCRIBED':
      return 'Thuốc đã có trong một đơn đang dùng khác của bệnh nhân.'
    case 'PRESCRIPTION_NOT_ACTIVE':
      return 'Đơn thuốc không còn ở trạng thái đang dùng, không thể sửa hoặc dừng lại.'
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

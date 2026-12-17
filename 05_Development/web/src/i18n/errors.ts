import { ApiError } from '../api/client'

// Vietnamese messages for the error codes of the API (ErrorCode) and for the fields of a validation error.
const ERROR_MESSAGES: Record<string, string> = {
  INVALID_CREDENTIALS: 'Email, số điện thoại hoặc mật khẩu không đúng.',
  ACCOUNT_LOCKED: 'Tài khoản đã bị khóa. Vui lòng liên hệ trung tâm.',
  WRONG_PLATFORM: 'Tài khoản này dùng trên ứng dụng di động E-Care, không đăng nhập trên web.',
  VALIDATION_ERROR: 'Thông tin chưa hợp lệ, vui lòng kiểm tra lại.',
  INVALID_OTP: 'Mã không đúng hoặc đã hết hạn. Vui lòng thử lại hoặc gửi lại mã.',
  NETWORK_ERROR: 'Không kết nối được máy chủ. Vui lòng thử lại sau.',
  DOCTOR_NOT_FOUND: 'Không tìm thấy bác sĩ.',
  FORBIDDEN: 'Bạn không có quyền thực hiện thao tác này.',
  NOTIFICATION_NOT_FOUND: 'Không tìm thấy thông báo.',
  SHIFT_HAS_APPOINTMENTS: 'Có ca đã có lịch hẹn nên không bỏ được. Hãy hủy hoặc dời lịch hẹn trước.',
  SHIFT_IN_PAST: 'Không sửa được lịch của ngày đã qua.',
  UNKNOWN: 'Đã có lỗi xảy ra. Vui lòng thử lại.',
  APPOINTMENT_NOT_FOUND: 'Không tìm thấy lịch khám.',
  APPOINTMENT_NOT_OPEN: 'Lịch khám này đã hoàn tất hoặc đã hủy.',
  APPOINTMENT_NOT_COMPLETED: 'Hãy lưu kết quả khám trước khi nhập ghi chú.',
  NOT_CHECKED_IN: 'Bệnh nhân chưa check-in nên chưa nhập được kết quả.',
  ALREADY_CHECKED_IN: 'Bệnh nhân đã được check-in cho lịch khám này.',
  CHECK_IN_NOT_TODAY: 'Chỉ check-in được lịch khám của hôm nay.',
  REEXAM_DATE_NOT_AFTER_VISIT: 'Ngày tái khám phải sau ngày khám này.',
  UNAUTHENTICATED: 'Phiên đăng nhập đã hết hạn. Vui lòng đăng nhập lại.',
  THRESHOLD_INVALID: 'Ngưỡng cảnh báo nằm ngoài giới hạn cho phép hoặc ngưỡng thấp không nhỏ hơn ngưỡng cao.',
  DEVICE_NOT_ASSIGNED: 'Đồng hồ chưa được đăng ký hoặc chưa gán cho bệnh nhân nào.',
  DEVICE_NOT_FOUND: 'Không tìm thấy thiết bị.',
  DEVICE_UID_TAKEN: 'Mã thiết bị này đã tồn tại.',
  PATIENT_HAS_DEVICE: 'Bệnh nhân này đang đeo một đồng hồ khác. Hãy thu hồi đồng hồ đó trước.',
  ALERT_NOT_FOUND: 'Không tìm thấy cảnh báo, hoặc cảnh báo đã được xử lý.',
  SYMPTOM_REPORT_NOT_FOUND: 'Không tìm thấy báo cáo triệu chứng.',
  NOT_FOUND: 'Không tìm thấy dữ liệu được yêu cầu.',
  CONFLICT: 'Thao tác không thực hiện được vì dữ liệu vừa bị thay đổi. Hãy tải lại trang.',
  SYMPTOM_NOT_FOUND: 'Không tìm thấy triệu chứng trong danh mục.',
  DUPLICATE_SYMPTOM: 'Tên triệu chứng này đã tồn tại.',
  CAREGIVER_TASK_TYPE_NOT_FOUND: 'Không tìm thấy dịch vụ chăm sóc trong danh mục.',
  NOT_RESPONSIBLE_DOCTOR: 'Bạn không phải là bác sĩ phụ trách của bệnh nhân này.',
  SLOT_NOT_AVAILABLE: 'Khung giờ này không còn trống.',
  PATIENT_TIME_CONFLICT: 'Bệnh nhân đã có lịch khám khác vào giờ này.',
  INTERNAL_ERROR: 'Máy chủ gặp lỗi khi xử lý (lỗi 500). Vui lòng thử lại sau hoặc báo cho nhóm phát triển.',
  UNKNOWN_ERROR: 'Máy chủ trả về lỗi không rõ nội dung.',
  APPOINTMENT_ALREADY_STARTED: 'Lịch khám đã bắt đầu, không thể hủy.',
  NO_SHOW_TOO_EARLY: 'Chỉ đánh dấu "Không đến" được sau giờ hẹn 30 phút.',
  EXAM_NOT_STARTED: 'Bạn chưa gọi bệnh nhân vào khám.',
  EXAM_INCOMPLETE: 'Cần nhập chẩn đoán và kết luận để hoàn tất buổi khám.',
  REEXAM_CHOICE_REQUIRED: 'Chọn bệnh nhân có cần tái khám hay không để hoàn tất buổi khám.',
  REEXAM_DATE_REQUIRED: 'Chọn ngày tái khám.',
  DUPLICATE_MEDICINE: 'Một thuốc bị kê hai lần trong cùng đơn.',
  MEDICINE_NOT_AVAILABLE: 'Hãy chọn một thuốc còn dùng trong danh mục.',
  MEDICINE_ALREADY_PRESCRIBED: 'Thuốc này đang có trong một đơn còn hiệu lực.',
  PRESCRIPTION_MEDICINE_UNRESOLVED: 'Đơn đang dùng có thuốc cũ chưa gắn danh mục; hãy sửa đơn đó trước.',
  PRESCRIPTION_END_DATE_TOO_EARLY: 'Ngày kết thúc đơn sớm hơn ngày uống cuối của một thuốc.',
  PRESCRIPTION_NOT_ACTIVE: 'Chỉ sửa hoặc ngưng được đơn đang hiệu lực.',
  APPOINTMENT_NOT_READY_FOR_PRESCRIPTION: 'Bệnh nhân phải check-in trước khi kê đơn.',
  PRESCRIPTION_TOO_LONG: 'Mỗi thuốc chỉ được kê tối đa 90 ngày.',
  PATIENT_IN_EXAM: 'Bệnh nhân đang được khám, không thể đánh dấu.',
  PHONE_ALREADY_USED: 'Số điện thoại này đã được dùng bởi tài khoản khác.',
  CCCD_ALREADY_USED: 'CCCD này đã được dùng bởi tài khoản khác.',
  EMAIL_ALREADY_USED: 'Email này đã được dùng bởi tài khoản khác.',
  LICENSE_ALREADY_USED: 'Số giấy phép này đã được dùng.',
}

const FIELD_MESSAGES: Record<string, string> = {
  frequencyNote: 'Nội dung ghi chú đang trống hoặc dài quá 4000 ký tự.',
  suggestedReexamDate: 'Tháng tái khám không hợp lệ.',
  findings: 'Chẩn đoán đang trống hoặc quá dài.',
  conclusion: 'Kết luận đang trống hoặc dài quá 4000 ký tự.',
  'vitals.pressureOrdered': 'HA tâm trương phải nhỏ hơn HA tâm thu.',
}

/** Message for an API error code; unknown codes get a general message. */
export function errorKey(code: string): string {
  return ERROR_MESSAGES[code] ?? ERROR_MESSAGES.UNKNOWN
}

/**
 * Exact text for an error: the field errors of a validation error, the message of a known code,
 * or for an unknown code the general message followed by the code, so the user can report it.
 */
export function errorText(err: unknown): string {
  if (!(err instanceof ApiError)) {
    const detail = err instanceof Error ? err.message : String(err)
    return `${ERROR_MESSAGES.UNKNOWN} (chi tiết: ${detail})`
  }
  if (err.code === 'VALIDATION_ERROR' && err.fieldErrors) {
    const lines = Object.entries(err.fieldErrors).map(([field, message]) => FIELD_MESSAGES[field] ?? `${field}: ${message}`)
    if (lines.length > 0) return lines.join(' ')
  }
  if (err.code in ERROR_MESSAGES) return ERROR_MESSAGES[err.code]
  return `${ERROR_MESSAGES.UNKNOWN} (mã lỗi: ${err.code}, HTTP ${err.status})`
}

/** errorText for API errors; for other errors (checks done in the app), their own message. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiError) return errorText(err)
  return err instanceof Error && err.message ? err.message : errorText(err)
}

/** Vietnamese names of the action codes and the roles shown on the audit log screen. */
const ACTIONS: Record<string, string> = {
  LOGIN: 'Đăng nhập',
  LOGIN_FAILED: 'Đăng nhập thất bại',
  LOGOUT: 'Đăng xuất',
  PROFILE_UPDATE: 'Cập nhật hồ sơ cá nhân',
  ACCOUNT_CREATE: 'Tạo tài khoản',
  ACCOUNT_REGISTER: 'Đăng ký tài khoản',
  ACCOUNT_UPDATE: 'Cập nhật tài khoản',
  ACCOUNT_LOCK: 'Khóa tài khoản',
  ACCOUNT_UNLOCK: 'Mở khóa tài khoản',
  PASSWORD_RESET_REQUEST: 'Yêu cầu đặt lại mật khẩu',
  PASSWORD_RESET: 'Đặt lại mật khẩu',
  PASSWORD_RESET_FAILED: 'Đặt lại mật khẩu thất bại',
  CHECK_IN_PATIENT: 'Check-in bệnh nhân',
  MARK_NO_SHOW: 'Đánh dấu không đến khám',
  CANCEL_APPOINTMENT: 'Hủy lịch khám',
  START_EXAM: 'Bắt đầu khám',
  SAVE_EXAM_DRAFT: 'Lưu nháp kết quả khám',
  RECORD_APPOINTMENT_RESULT: 'Ghi kết quả khám',
  SAVE_CARE_NOTE: 'Lưu ghi chú chăm sóc',
  PATIENT_NOT_PRESENT: 'Bệnh nhân vắng mặt',
  EXPORT_VISIT_RESULT: 'Xuất kết quả khám',
  EXPORT_AUDIT_LOG: 'Xuất nhật ký hệ thống',
  CREATE_PRESCRIPTION: 'Kê đơn thuốc',
  CREATE_CAREGIVER_TASK: 'Tạo công việc chăm sóc',
  CHECK_IN_CAREGIVER_TASK: 'Check-in công việc chăm sóc',
  COMPLETE_CAREGIVER_TASK: 'Hoàn tất công việc chăm sóc',
  UPDATE_FAMILY_LINK: 'Cập nhật liên kết người nhà',
  CANCEL_CAREGIVER_TASK: 'Hủy công việc chăm sóc',
  REQUEST_CHECK_IN_CAREGIVER_TASK: 'Yêu cầu xác nhận check-in',
  CONFIRM_CHECK_IN_CAREGIVER_TASK: 'Xác nhận check-in công việc',
  REQUEST_CHECK_OUT_CAREGIVER_TASK: 'Yêu cầu xác nhận check-out',
  CONFIRM_CHECK_OUT_CAREGIVER_TASK: 'Xác nhận check-out công việc',
  CONFIRM_MEDICATION_DOSE: 'Xác nhận uống thuốc',
  CREATE_CARE_PLAN: 'Tạo kế hoạch chăm sóc',
  UPDATE_CARE_PLAN: 'Cập nhật kế hoạch chăm sóc',
  CREATE_CHRONIC_CONDITION: 'Thêm bệnh mạn tính',
  UPDATE_CHRONIC_CONDITION: 'Cập nhật bệnh mạn tính',
  UPDATE_MEDICAL_RECORD: 'Cập nhật hồ sơ bệnh án',
  UPDATE_PRESCRIPTION: 'Cập nhật đơn thuốc',
  MANAGE_TASK_CATALOG: 'Quản lý danh mục dịch vụ',
  REMOVE_FAMILY_LINK: 'Hủy liên kết người nhà',
  STOP_PRESCRIPTION: 'Ngừng đơn thuốc',
  PATIENT_DOCTOR_CHANGE: 'Đổi bác sĩ phụ trách',
  RESPONSIBLE_DOCTOR_CHANGE: 'Đổi bác sĩ phụ trách',
  MANAGE_SYMPTOM_CATALOG: 'Quản lý danh mục triệu chứng',
  VIEW_APPOINTMENT: 'Xem lịch khám',
  VIEW_PRESCRIBING_CONTEXT: 'Xem thông tin kê đơn',
  VIEW_PATIENT_PROFILE: 'Xem hồ sơ bệnh nhân',
  VIEW_MEDICAL_RECORD: 'Xem hồ sơ bệnh án',
  VIEW_CARE_PLANS: 'Xem kế hoạch chăm sóc',
  VIEW_PRESCRIPTIONS: 'Xem danh sách đơn thuốc',
  VIEW_PRESCRIPTION: 'Xem chi tiết đơn thuốc',
  VIEW_MEDICATION_DOSES: 'Xem lịch uống thuốc',
  VIEW_MEDICATION_ADHERENCE: 'Xem tuân thủ dùng thuốc',
  VIEW_PATIENT_CARE_INFO: 'Xem thông tin chăm sóc của bệnh nhân',
  VIEW_VITALS: 'Xem chỉ số sinh hiệu',
  VIEW_ALERTS: 'Xem cảnh báo',
  VIEW_SYMPTOM_REPORTS: 'Xem báo cáo triệu chứng',
}

const ROLES: Record<string, string> = {
  ELDERLY: 'Người cao tuổi',
  FAMILY_MEMBER: 'Người nhà',
  DOCTOR: 'Bác sĩ',
  NURSE: 'Điều dưỡng',
  CAREGIVER: 'Người chăm sóc',
  STAFF: 'Nhân viên',
  ADMINISTRATOR: 'Quản trị',
}

const TARGETS: Record<string, string> = {
  Patient: 'Bệnh nhân',
  Appointment: 'Lịch khám',
  MedicalRecord: 'Hồ sơ bệnh án',
  Prescription: 'Đơn thuốc',
  SymptomReport: 'Báo cáo triệu chứng',
  User: 'Tài khoản',
  AuditLog: 'Nhật ký hệ thống',
}

/** Unknown codes are shown as they are. */
export const actionLabel = (code: string) => ACTIONS[code] ?? code
export const roleLabel = (code: string) => ROLES[code] ?? code
export const ROLE_CODES = Object.keys(ROLES)

export function targetLabel(entity: string, id: number | null, patientLabel: string | null): string {
  if (patientLabel) return patientLabel
  const name = TARGETS[entity] ?? entity
  return id !== null ? `${name} #${id}` : name
}

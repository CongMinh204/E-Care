// Vietnamese labels for codes sent by the API. The web app is Vietnamese only.

export const ROLE_LABEL: Record<string, string> = {
  DOCTOR: 'Bác sĩ',
  STAFF: 'Nhân viên trung tâm',
  ADMINISTRATOR: 'Quản trị hệ thống',
  CAREGIVER: 'Người chăm sóc',
  ELDERLY: 'Người cao tuổi',
  FAMILY_MEMBER: 'Người nhà',
}

export const ROLE_SHORT_LABEL: Record<string, string> = {
  DOCTOR: 'Bác sĩ',
  STAFF: 'Nhân viên',
  ADMINISTRATOR: 'Quản trị viên',
}

export const ACCOUNT_STATUS_LABEL: Record<string, string> = {
  Active: 'Hoạt động',
  Locked: 'Đã khóa',
}

export const GENDER_LABEL: Record<string, string> = {
  Male: 'Nam',
  Female: 'Nữ',
  Other: 'Khác',
}

export const APPOINTMENT_RANGE_LABEL: Record<string, string> = {
  TODAY: 'Hôm nay',
  WEEK: 'Tuần này',
  ALL: 'Tất cả',
}

/** Vietnamese name of a caregiver service; a name without a translation is shown as stored. */
const SERVICE_LABEL: Record<string, string> = {
  'Bathing assistance': 'Hỗ trợ tắm rửa',
  'Meal assistance': 'Hỗ trợ ăn uống',
  'Walking assistance': 'Hỗ trợ đi lại',
  'Medication reminder': 'Nhắc uống thuốc',
  'Room cleaning': 'Dọn dẹp phòng',
}
export function serviceName(name: string): string {
  return SERVICE_LABEL[name] ?? name
}

/** Names of the signs on the administrator statistics screen (UC-50). */
export const STAT_CATEGORY_LABEL: Record<string, string> = {
  PASSWORD_GUESSING: 'Dò mật khẩu',
  IP_MANY_ACCOUNTS: 'Một IP thử nhiều tài khoản',
  ACCOUNT_LOCK_CHANGE: 'Khóa hoặc mở khóa tài khoản',
  PASSWORD_RESET: 'Đặt lại mật khẩu tài khoản',
  DOCTOR_CHANGE: 'Đổi bác sĩ phụ trách',
}

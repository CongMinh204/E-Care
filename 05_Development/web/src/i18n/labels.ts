// Vietnamese labels for codes sent by the API. The web app is Vietnamese only.

export const ROLE_LABEL: Record<string, string> = {
  DOCTOR: 'Bác sĩ',
  STAFF: 'Nhân viên trung tâm',
  ADMINISTRATOR: 'Quản trị hệ thống',
  CAREGIVER: 'Người chăm sóc',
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

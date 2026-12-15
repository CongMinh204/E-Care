// Vietnamese labels for codes sent by the API. The mobile app is Vietnamese only.

export const GENDER_LABEL: Record<string, string> = {
  FEMALE: 'Nữ',
  MALE: 'Nam',
  OTHER: 'Khác',
}

/** Short role name on the profile card. */
export const ROLE_BADGE: Record<string, string> = {
  ELDERLY: 'Người cao tuổi',
  FAMILY_MEMBER: 'Người nhà',
  CAREGIVER: 'Người chăm sóc',
}

/** Line under the role badge; the family text has the number of linked people. */
export function roleSubText(role: string, linked: number): string {
  if (role === 'FAMILY_MEMBER') return `Đang theo dõi ${linked} người thân`
  if (role === 'CAREGIVER') return 'Nhân viên của trung tâm'
  return 'Bệnh nhân của trung tâm'
}

/** How to address the elderly user in the greeting. */
export const HOME_TITLE: Record<string, string> = {
  FEMALE: 'bà',
  MALE: 'ông',
  OTHER: 'bạn',
}

export const APPOINTMENT_STATUS_LABEL: Record<string, string> = {
  Booked: 'Đã đặt',
  Completed: 'Hoàn tất',
  Cancelled: 'Đã hủy',
  NoShow: 'Không đến',
  Pending: 'Chờ kết quả',
  Waiting: 'Đang chờ khám',
}

const WEEKDAY_SHORT = ['T2', 'T3', 'T4', 'T5', 'T6', 'T7', 'CN']
const WEEKDAY_LONG = ['Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy', 'Chủ Nhật']

/** isoDay: 1 = Monday ... 7 = Sunday. */
export function weekdayShort(isoDay: number): string {
  return WEEKDAY_SHORT[isoDay - 1]
}
export function weekdayLong(isoDay: number): string {
  return WEEKDAY_LONG[isoDay - 1]
}

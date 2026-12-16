import type { IconName } from '../components/Icon'
import type { Role, WebRole } from '../types/auth'

export interface MenuItem {
  /** Full path, e.g. /doctor/patients */
  path: string
  label: string
  icon: IconName
  /** Header title; the menu label is used when empty. */
  title?: string
  subtitle?: string
}

export const WEB_ROLES: readonly WebRole[] = ['DOCTOR', 'STAFF', 'ADMINISTRATOR']

export function isWebRole(role: Role): role is WebRole {
  return (WEB_ROLES as readonly Role[]).includes(role)
}

/** Home screen after login (UC-01 step 6), as in the mock-up. */
export const HOME_PATH: Record<WebRole, string> = {
  DOCTOR: '/doctor/patients',
  STAFF: '/staff/check-in',
  ADMINISTRATOR: '/admin/accounts',
}

/** Sidebar menus, same order as the mock-up (DR_, ST_, AD_ screens). */
export const MENUS: Record<WebRole, MenuItem[]> = {
  DOCTOR: [
    {
      path: '/doctor/patients',
      label: 'Bệnh nhân',
      icon: 'users',
      title: 'Danh sách bệnh nhân',
      subtitle: 'Bệnh nhân bạn phụ trách',
    },
    {
      path: '/doctor/appointments',
      label: 'Lịch khám',
      icon: 'calendar',
      title: 'Lịch khám của tôi',
      subtitle: 'Buổi khám và trạng thái check-in từ nhân viên trung tâm',
    },
    { path: '/doctor/alerts', label: 'Cảnh báo', icon: 'alert' },
    { path: '/doctor/symptom-reports', label: 'Báo cáo triệu chứng', icon: 'message' },
    {
      path: '/doctor/thresholds',
      label: 'Cấu hình ngưỡng',
      icon: 'sliders',
      title: 'Cấu hình ngưỡng cảnh báo',
      subtitle: 'Ngưỡng nhịp tim và SpO₂ của đồng hồ cho từng bệnh nhân',
    },
    {
      path: '/doctor/work-schedule',
      label: 'Lịch làm việc',
      icon: 'calendar',
      title: 'Lịch làm việc của tôi',
      subtitle: 'Chỉ xem, không chỉnh sửa',
    },
  ],
  STAFF: [
    {
      path: '/staff/check-in',
      label: 'Check-in bệnh nhân',
      icon: 'check',
      subtitle: 'Xác nhận bệnh nhân đã đến trung tâm',
    },
    { path: '/staff/patients', label: 'Hồ sơ bệnh nhân', icon: 'users' },
    { path: '/staff/alerts', label: 'Cảnh báo', icon: 'alert' },
    { path: '/staff/caregiver-tasks', label: 'Yêu cầu chăm sóc', icon: 'clipboard' },
    { path: '/staff/devices', label: 'Thiết bị', icon: 'watch' },
    {
      path: '/staff/doctor-schedules',
      label: 'Lịch bác sĩ',
      icon: 'calendar',
      title: 'Lịch làm việc của bác sĩ',
      subtitle: 'Nhập và chỉnh sửa theo bác sĩ',
    },
    {
      path: '/staff/doctor-reports',
      label: 'Báo cáo bác sĩ',
      icon: 'chart',
      subtitle: 'Theo dõi mỗi bác sĩ đang quản lý và đã khám bao nhiêu bệnh nhân',
    },
    { path: '/staff/symptom-catalog', label: 'Danh mục triệu chứng', icon: 'list' },
    { path: '/staff/task-catalog', label: 'Danh mục dịch vụ chăm sóc', icon: 'list' },
    { path: '/staff/accounts', label: 'Tài khoản', icon: 'user' },
  ],
  ADMINISTRATOR: [
    {
      path: '/admin/accounts',
      label: 'Tài khoản',
      icon: 'users',
      subtitle: 'Quản lý toàn bộ tài khoản hệ thống',
    },
    {
      path: '/admin/audit-log',
      label: 'Nhật ký hệ thống',
      icon: 'file',
      subtitle: 'Ghi lại các thao tác quan trọng trong hệ thống',
    },
    {
      path: '/admin/statistics',
      label: 'Thống kê hệ thống',
      icon: 'chart',
      subtitle: 'Số trường hợp của từng dấu hiệu bất thường. Bấm vào một cột để xem danh sách.',
    },
  ],
}

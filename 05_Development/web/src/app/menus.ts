import type { IconName } from '../components/Icon'
import type { MessageKey } from '../i18n/vi'
import type { Role, WebRole } from '../types/auth'

export interface MenuItem {
  /** Full path, e.g. /doctor/patients */
  path: string
  labelKey: MessageKey
  icon: IconName
  /** Header title; the menu label is used when empty. */
  titleKey?: MessageKey
  subtitleKey?: MessageKey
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
      labelKey: 'menu.doctor.patients',
      icon: 'users',
      titleKey: 'page.doctor.patients.title',
      subtitleKey: 'page.doctor.patients.subtitle',
    },
    {
      path: '/doctor/appointments',
      labelKey: 'menu.doctor.appointments',
      icon: 'calendar',
      titleKey: 'page.doctor.appointments.title',
      subtitleKey: 'page.doctor.appointments.subtitle',
    },
    { path: '/doctor/alerts', labelKey: 'menu.doctor.alerts', icon: 'alert' },
    { path: '/doctor/symptom-reports', labelKey: 'menu.doctor.symptomReports', icon: 'message' },
    {
      path: '/doctor/work-schedule',
      labelKey: 'menu.doctor.workSchedule',
      icon: 'calendar',
      titleKey: 'page.doctor.workSchedule.title',
      subtitleKey: 'page.doctor.workSchedule.subtitle',
    },
  ],
  STAFF: [
    {
      path: '/staff/check-in',
      labelKey: 'menu.staff.checkIn',
      icon: 'check',
      subtitleKey: 'page.staff.checkIn.subtitle',
    },
    { path: '/staff/patients', labelKey: 'menu.staff.patients', icon: 'users' },
    { path: '/staff/alerts', labelKey: 'menu.staff.alerts', icon: 'alert' },
    { path: '/staff/caregiver-tasks', labelKey: 'menu.staff.caregiverTasks', icon: 'clipboard' },
    { path: '/staff/devices', labelKey: 'menu.staff.devices', icon: 'watch' },
    {
      path: '/staff/doctor-schedules',
      labelKey: 'menu.staff.doctorSchedules',
      icon: 'calendar',
      titleKey: 'page.staff.doctorSchedules.title',
      subtitleKey: 'page.staff.doctorSchedules.subtitle',
    },
    { path: '/staff/reports', labelKey: 'menu.staff.reports', icon: 'chart' },
    {
      path: '/staff/doctor-reports',
      labelKey: 'menu.staff.doctorReports',
      icon: 'chart',
      subtitleKey: 'page.staff.doctorReports.subtitle',
    },
    { path: '/staff/accounts', labelKey: 'menu.staff.accounts', icon: 'user' },
    { path: '/staff/thresholds', labelKey: 'menu.staff.thresholds', icon: 'sliders' },
    { path: '/staff/symptom-catalog', labelKey: 'menu.staff.symptomCatalog', icon: 'list' },
    { path: '/staff/task-catalog', labelKey: 'menu.staff.taskCatalog', icon: 'list' },
  ],
  ADMINISTRATOR: [
    {
      path: '/admin/accounts',
      labelKey: 'menu.admin.accounts',
      icon: 'users',
      subtitleKey: 'page.admin.accounts.subtitle',
    },
    {
      path: '/admin/audit-log',
      labelKey: 'menu.admin.auditLog',
      icon: 'file',
      subtitleKey: 'page.admin.auditLog.subtitle',
    },
    { path: '/admin/statistics', labelKey: 'menu.admin.statistics', icon: 'chart' },
  ],
}

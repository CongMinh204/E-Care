import type { MessageKey } from './vi'

// English texts. TypeScript reports a missing key.
export const en: Record<MessageKey, string> = {
  'app.name': 'E-Care',

  'login.heroTitle': 'Elderly care management on one platform',
  'login.feature.vitals': 'Vital-sign monitoring with threshold alerts',
  'login.feature.orders': 'Care orders, prescriptions and care plans in one place',
  'login.feature.roles': 'Role-based access with a system audit log',
  'login.title': 'Log in',
  'login.subtitle': 'For doctors, center staff and administrators.',
  'login.identifier': 'Email or phone number',
  'login.identifierPlaceholder': 'Enter your email or phone number',
  'login.password': 'Password',
  'login.passwordPlaceholder': 'Enter your password',
  'login.forgot': 'Forgot password?',
  'login.submit': 'Log in',
  'login.submitting': 'Logging in…',
  'login.empty': 'Please enter your email or phone number and your password.',

  'error.INVALID_CREDENTIALS': 'Wrong email, phone number or password.',
  'error.EMAIL_NOT_UNIQUE': 'This email belongs to several accounts. Please log in with your phone number.',
  'error.ACCOUNT_LOCKED': 'This account is locked. Please contact the center.',
  'error.WRONG_PLATFORM': 'This account uses the E-Care mobile app and cannot log in on the web.',
  'error.VALIDATION_ERROR': 'Some information is not valid, please check it.',
  'error.NETWORK_ERROR': 'Cannot reach the server. Please try again later.',
  'error.UNKNOWN': 'Something went wrong. Please try again.',

  'common.loading': 'Loading…',
  'common.logout': 'Log out',
  'common.comingSoon': 'This feature is under development.',
  'common.backToLogin': 'Back to login',
  'common.profile': 'My profile',

  'role.DOCTOR': 'Doctor',
  'role.STAFF': 'Center staff',
  'role.ADMINISTRATOR': 'System administration',
  'role.doctorPrefix': 'Dr.',

  'menu.doctor.patients': 'Patients',
  'menu.doctor.appointments': 'Appointments',
  'menu.doctor.alerts': 'Alerts',
  'menu.doctor.symptomReports': 'Symptom reports',
  'menu.doctor.careOrders': 'Care orders',
  'menu.doctor.workSchedule': 'Working schedule',

  'menu.staff.checkIn': 'Patient check-in',
  'menu.staff.patients': 'Patients',
  'menu.staff.alerts': 'Alerts',
  'menu.staff.caregiverTasks': 'Caregiver tasks',
  'menu.staff.devices': 'Devices',
  'menu.staff.doctorSchedules': 'Doctor schedules',
  'menu.staff.reports': 'Operation reports',
  'menu.staff.accounts': 'Accounts',
  'menu.staff.thresholds': 'Alert thresholds',
  'menu.staff.symptomCatalog': 'Symptom catalog',
  'menu.staff.taskCatalog': 'Service catalog',

  'menu.admin.accounts': 'Accounts',
  'menu.admin.auditLog': 'Audit log',
  'menu.admin.statistics': 'System statistics',

  'page.doctor.patients.title': 'Patient list',
  'page.doctor.patients.subtitle': 'Patients under your care',
  'page.staff.checkIn.subtitle': 'Confirm that patients have arrived at the center',
  'page.admin.accounts.subtitle': 'Manage all accounts of the system',
  'page.forgot.title': 'Forgot password',
}

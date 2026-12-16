import type { ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { ComingSoon } from '../components/ComingSoon'
import AuditLogPage from '../admin/AuditLogPage'
import StatisticsPage from '../admin/StatisticsPage'
import { AccountManagementPage } from '../common/AccountManagementPage'
import { ProfilePage } from '../common/ProfilePage'
import AlertListPage from '../doctor/AlertListPage'
import { AppointmentDetailPage } from '../doctor/AppointmentDetailPage'
import { AppointmentListPage } from '../doctor/AppointmentListPage'
import PatientDetailPage from '../doctor/PatientDetailPage'
import { PatientListPage } from '../doctor/PatientListPage'
import SymptomReportsPage from '../doctor/SymptomReportsPage'
import { ThresholdDetailPage, ThresholdListPage } from '../doctor/ThresholdPages'
import { WorkSchedulePage } from '../doctor/WorkSchedulePage'
import { ForgotPasswordPage } from '../guest/ForgotPasswordPage'
import { GuestHomePage } from '../guest/GuestHomePage'
import { LoginPage } from '../guest/LoginPage'
import AlertDetailPage from '../staff/AlertDetailPage'
import AlertsPage from '../staff/AlertsPage'
import CaregiverTasksPage from '../staff/CaregiverTasksPage'
import { CheckInPage } from '../staff/CheckInPage'
import DevicesPage from '../staff/DevicesPage'
import { DoctorSchedulePage } from '../staff/DoctorSchedulePage'
import StaffPatientListPage from '../staff/StaffPatientListPage'
import StaffPatientProfilePage from '../staff/StaffPatientProfilePage'
import DoctorReportPage from '../staff/DoctorReportPage'
import DoctorReportPatientsPage from '../staff/DoctorReportPatientsPage'
import SymptomCatalogPage from '../staff/SymptomCatalogPage'
import TaskCatalogPage from '../staff/TaskCatalogPage'
import type { WebRole } from '../types/auth'
import { RequireRole } from './RequireRole'
import { RootRedirect } from './RootRedirect'
import { WebLayout } from './layouts/WebLayout'
import { HOME_PATH, MENUS, WEB_ROLES } from './menus'

/** Screens opened from a menu screen (not in the menu themselves), per role. */
const SUB_PAGES: Partial<Record<WebRole, RouteObject[]>> = {
  DOCTOR: [
    { path: '/doctor/appointments/:appointmentId', element: <AppointmentDetailPage /> },
    { path: '/doctor/patients/:id', element: <PatientDetailPage /> },
    { path: '/doctor/thresholds/:patientId', element: <ThresholdDetailPage /> },
  ],
  STAFF: [
    { path: '/staff/patients/:id', element: <StaffPatientProfilePage /> },
    { path: '/staff/doctor-reports/:doctorId', element: <DoctorReportPatientsPage /> },
    { path: '/staff/alerts/:patientId', element: <AlertDetailPage /> },
  ],
}

/** Screens that are built. Every other menu item shows the "under development" page. */
const PAGES: Record<string, ReactNode> = {
  [HOME_PATH.DOCTOR]: <PatientListPage />,
  '/doctor/appointments': <AppointmentListPage />,
  '/doctor/alerts': <AlertListPage />,
  '/doctor/symptom-reports': <SymptomReportsPage />,
  '/doctor/work-schedule': <WorkSchedulePage />,
  '/doctor/thresholds': <ThresholdListPage />,
  [HOME_PATH.STAFF]: <CheckInPage />,
  '/staff/patients': <StaffPatientListPage />,
  '/staff/alerts': <AlertsPage />,
  '/staff/caregiver-tasks': <CaregiverTasksPage />,
  '/staff/devices': <DevicesPage />,
  '/staff/doctor-schedules': <DoctorSchedulePage />,
  '/staff/doctor-reports': <DoctorReportPage />,
  '/staff/symptom-catalog': <SymptomCatalogPage />,
  [HOME_PATH.ADMINISTRATOR]: <AccountManagementPage />,
  '/admin/audit-log': <AuditLogPage />,
  '/admin/statistics': <StatisticsPage />,
  '/staff/accounts': <AccountManagementPage />,
  '/staff/task-catalog': <TaskCatalogPage />,
}

function roleRoutes(role: WebRole): RouteObject {
  return {
    element: (
      <RequireRole roles={[role]}>
        <WebLayout />
      </RequireRole>
    ),
    children: [
      ...MENUS[role].map((item) => ({
        path: item.path,
        element: PAGES[item.path] ?? <ComingSoon />,
      })),
      ...(SUB_PAGES[role] ?? []),
    ],
  }
}

export const router = createBrowserRouter([
  { path: '/login', element: <LoginPage /> },
  { path: '/forgot-password', element: <ForgotPasswordPage /> },
  ...WEB_ROLES.map(roleRoutes),
  {
    element: (
      <RequireRole roles={WEB_ROLES}>
        <WebLayout />
      </RequireRole>
    ),
    children: [{ path: '/profile', element: <ProfilePage /> }],
  },
  { path: '/', element: <RootRedirect guestHome={<GuestHomePage />} /> },
  { path: '*', element: <RootRedirect /> },
])
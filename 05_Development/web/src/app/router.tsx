import type { ReactNode } from 'react'
import { createBrowserRouter, type RouteObject } from 'react-router-dom'
import { AccountListPage } from '../admin/AccountListPage'
import { ComingSoon } from '../components/ComingSoon'
import { AppointmentDetailPage } from '../doctor/AppointmentDetailPage'
import { AppointmentListPage } from '../doctor/AppointmentListPage'
import { PatientListPage } from '../doctor/PatientListPage'
import { WorkSchedulePage } from '../doctor/WorkSchedulePage'
import { ForgotPasswordPage } from '../guest/ForgotPasswordPage'
import { LoginPage } from '../guest/LoginPage'
import { CheckInPage } from '../staff/CheckInPage'
import { DoctorSchedulePage } from '../staff/DoctorSchedulePage'
import type { WebRole } from '../types/auth'
import { RequireRole } from './RequireRole'
import { RootRedirect } from './RootRedirect'
import { WebLayout } from './layouts/WebLayout'
import { HOME_PATH, MENUS, WEB_ROLES } from './menus'

/** Screens opened from a menu screen (not in the menu themselves), per role. */
const SUB_PAGES: Partial<Record<WebRole, RouteObject[]>> = {
  DOCTOR: [{ path: '/doctor/appointments/:appointmentId', element: <AppointmentDetailPage /> }],
}

/** Screens that are built. Every other menu item shows the "under development" page. */
const PAGES: Record<string, ReactNode> = {
  [HOME_PATH.DOCTOR]: <PatientListPage />,
  '/doctor/appointments': <AppointmentListPage />,
  '/doctor/work-schedule': <WorkSchedulePage />,
  [HOME_PATH.STAFF]: <CheckInPage />,
  '/staff/doctor-schedules': <DoctorSchedulePage />,
  [HOME_PATH.ADMINISTRATOR]: <AccountListPage />,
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
    children: [{ path: '/profile', element: <ComingSoon /> }],
  },
  { path: '/', element: <RootRedirect /> },
  { path: '*', element: <RootRedirect /> },
])

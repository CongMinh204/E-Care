import type { Appointment } from '../types/appointment'

// Route names and parameters shared by the role navigators.
// The appointment screens are used by both the elderly user and family members.

export type AppointmentRoutes = {
  Appointments: { patientId?: number } | undefined
  BookAppointment: { patientId?: number } | undefined
  /**
   * One appointment opened from the list; patientName is shown at the top. visits: the patient's completed
   * visits, newest first, to move to the previous or next result.
   */
  AppointmentDetail: { appointment: Appointment; patientName?: string; visits?: Appointment[] }
}

// Screens of a visitor who is not logged in (login, forgot password, registration).
export type GuestRoutes = {
  Login: { registered?: boolean; phone?: string } | undefined
  ForgotPassword: undefined
  RegisterType: undefined
  RegisterElderly: undefined
  RegisterFamily: undefined
  RegisterPassword: { step1: RegisterStep1 }
}

/** What the first registration step collected; the second step adds the password. */
export type RegisterStep1 =
  | { accountType: 'ELDERLY'; fullName: string; phone: string; cccd: string; dateOfBirth: string; gender: 'MALE' | 'FEMALE' | 'OTHER' }
  | { accountType: 'FAMILY_MEMBER'; fullName: string; phone: string; cccd: string; email: string; address: string }

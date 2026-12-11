// Types matching the back-end DTOs of /api/v1/auth (LoginResponse, UserInfoResponse).

export type Role =
  | 'ELDERLY'
  | 'FAMILY_MEMBER'
  | 'DOCTOR'
  | 'NURSE'
  | 'CAREGIVER'
  | 'STAFF'
  | 'ADMINISTRATOR'

/** Roles that use the web app. The other roles use the mobile app. */
export type WebRole = 'DOCTOR' | 'STAFF' | 'ADMINISTRATOR'

export interface UserInfo {
  userId: number
  fullName: string
  email: string | null
  phone: string
  cccd: string
  role: Role
}

export interface DoctorDetails {
  specialty: string
  licenseNumber: string
  qualification: string
  yearsOfExperience: number
  room: string
  bio: string | null
}

export interface StaffDetails {
  department: string
  position: string
}

/** UC-05: the account plus the details of the role's own table (doctor for a Doctor, staff for a Staff). */
export interface Profile {
  user: UserInfo
  doctor: DoctorDetails | null
  staff: StaffDetails | null
}

export interface LoginResponse {
  token: string
  /** ISO date-time */
  expiresAt: string
  user: UserInfo
}

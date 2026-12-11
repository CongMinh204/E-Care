// Types matching the back-end DTOs of the account screens (UC-06, UC-64).
import type { DoctorDetails, Role, StaffDetails } from './auth'

export type AccountStatus = 'Active' | 'Locked'

export interface AccountSummary {
  userId: number
  fullName: string
  phone: string
  email: string | null
  cccd: string // masked in the list, in full in the detail of one account
  role: Role
  status: AccountStatus
}

export interface NurseDetails {
  licenseNumber: string
  qualification: string
  specialty: string
  yearsOfExperience: number
}

export interface CaregiverDetails {
  skills: string | null
  certifications: string | null
  yearsOfExperience: number
}

/** One account with the details of its role: only the one that matches the role is set. */
export interface AccountDetail {
  account: AccountSummary
  doctor: DoctorDetails | null
  staff: StaffDetails | null
  nurse: NurseDetails | null
  caregiver: CaregiverDetails | null
}

export interface CreatedAccount {
  account: AccountDetail
  /** Shown only once, right after the account is created. */
  temporaryPassword: string
}

/** Body of create (role needed) and edit (role ignored). */
export interface AccountInput {
  role?: Role
  fullName: string
  phone: string
  email: string
  cccd: string
  specialty?: string
  licenseNumber?: string
  qualification?: string
  yearsOfExperience?: number | null
  room?: string
  bio?: string
  department?: string
  position?: string
  skills?: string
  certifications?: string
}

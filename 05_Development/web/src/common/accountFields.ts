import type { AccountDetail, AccountInput } from '../types/account'
import type { Role } from '../types/auth'

/** Roles each manager may create: the Administrator creates Staff, Staff create Doctor and Caregiver. */
export const MANAGED_ROLES: Record<string, Role[]> = {
  ADMINISTRATOR: ['STAFF'],
  STAFF: ['DOCTOR', 'CAREGIVER'],
}

/** Roles each manager sees in the list and may lock or unlock. The Administrator sees every account except Administrators. */
export const VIEWED_ROLES: Record<string, Role[]> = {
  ADMINISTRATOR: ['STAFF', 'DOCTOR', 'CAREGIVER', 'ELDERLY', 'FAMILY_MEMBER'],
  STAFF: ['DOCTOR', 'CAREGIVER'],
}

export type FieldKey =
  | 'specialty' | 'licenseNumber' | 'qualification' | 'yearsOfExperience' | 'room' | 'bio'
  | 'department' | 'position' | 'skills' | 'certifications'

export interface FieldSpec {
  key: FieldKey
  label: string
  required: boolean
  kind?: 'number' | 'textarea'
}

/** The details of each role's own table (what the back end asks for). */
export const ROLE_FIELDS: Partial<Record<Role, FieldSpec[]>> = {
  DOCTOR: [
    { key: 'specialty', label: 'Chuyên khoa', required: true },
    { key: 'licenseNumber', label: 'Số giấy phép hành nghề', required: true },
    { key: 'qualification', label: 'Bằng cấp', required: true },
    { key: 'yearsOfExperience', label: 'Số năm kinh nghiệm', required: true, kind: 'number' },
    { key: 'room', label: 'Phòng khám', required: true },
    { key: 'bio', label: 'Giới thiệu', required: false, kind: 'textarea' },
  ],
  STAFF: [
    { key: 'department', label: 'Phòng ban', required: true },
    { key: 'position', label: 'Chức vụ', required: true },
  ],
  CAREGIVER: [
    { key: 'skills', label: 'Kỹ năng', required: false, kind: 'textarea' },
    { key: 'certifications', label: 'Chứng chỉ', required: false, kind: 'textarea' },
    { key: 'yearsOfExperience', label: 'Số năm kinh nghiệm', required: true, kind: 'number' },
  ],
}

/** CCCD: exactly 12 digits (same rule as the back end). */
export const CCCD_RULE = /^\d{12}$/

/** Everything typed in the form, as text. */
export type FormState = { fullName: string; phone: string; email: string; cccd: string } & Record<FieldKey, string>

export const EMPTY_FORM: FormState = {
  fullName: '', phone: '', email: '', cccd: '',
  specialty: '', licenseNumber: '', qualification: '', yearsOfExperience: '', room: '', bio: '',
  department: '', position: '', skills: '', certifications: '',
}

/** Form values of an existing account. */
export function formFromDetail(detail: AccountDetail): FormState {
  const { account } = detail
  const source: Record<string, string | number | null | undefined> = {
    ...(detail.doctor ?? {}), ...(detail.staff ?? {}), ...(detail.caregiver ?? {}),
  }
  const form: FormState = { ...EMPTY_FORM, fullName: account.fullName, phone: account.phone, email: account.email ?? '', cccd: account.cccd }
  for (const field of ROLE_FIELDS[account.role] ?? []) {
    form[field.key] = String(source[field.key] ?? '')
  }
  return form
}

/** True when every required field of the role is filled. */
export function isFormComplete(role: Role, form: FormState): boolean {
  if (!form.fullName.trim() || !form.phone.trim() || !form.email.trim()) return false
  if (!CCCD_RULE.test(form.cccd.trim())) return false
  return (ROLE_FIELDS[role] ?? []).every((f) => !f.required || form[f.key].trim() !== '')
}

/** Request body: only the fields of the role are sent. */
export function inputFromForm(role: Role, form: FormState): AccountInput {
  const input: AccountInput = { role, fullName: form.fullName, phone: form.phone, email: form.email, cccd: form.cccd.trim() }
  for (const field of ROLE_FIELDS[role] ?? []) {
    if (field.kind === 'number') {
      input[field.key as 'yearsOfExperience'] = form[field.key].trim() === '' ? null : Number(form[field.key])
    } else {
      input[field.key as 'specialty'] = form[field.key]
    }
  }
  return input
}

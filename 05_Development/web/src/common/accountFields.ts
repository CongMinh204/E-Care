import type { AccountDetail, AccountInput } from '../types/account'
import type { Role } from '../types/auth'
import type { MessageKey } from '../i18n/vi'

/** Roles each manager may create: the Administrator creates Staff, Staff create Doctor, Nurse and Caregiver. */
export const MANAGED_ROLES: Record<string, Role[]> = {
  ADMINISTRATOR: ['STAFF'],
  STAFF: ['DOCTOR', 'NURSE', 'CAREGIVER'],
}

export type FieldKey =
  | 'specialty' | 'licenseNumber' | 'qualification' | 'yearsOfExperience' | 'room' | 'bio'
  | 'department' | 'position' | 'skills' | 'certifications'

export interface FieldSpec {
  key: FieldKey
  labelKey: MessageKey
  required: boolean
  kind?: 'number' | 'textarea'
}

/** The details of each role's own table (what the back end asks for). */
export const ROLE_FIELDS: Partial<Record<Role, FieldSpec[]>> = {
  DOCTOR: [
    { key: 'specialty', labelKey: 'profile.specialty', required: true },
    { key: 'licenseNumber', labelKey: 'profile.licenseNumber', required: true },
    { key: 'qualification', labelKey: 'profile.qualification', required: true },
    { key: 'yearsOfExperience', labelKey: 'profile.experience', required: true, kind: 'number' },
    { key: 'room', labelKey: 'profile.room', required: true },
    { key: 'bio', labelKey: 'profile.bio', required: false, kind: 'textarea' },
  ],
  STAFF: [
    { key: 'department', labelKey: 'profile.department', required: true },
    { key: 'position', labelKey: 'profile.position', required: true },
  ],
  NURSE: [
    { key: 'licenseNumber', labelKey: 'profile.licenseNumber', required: true },
    { key: 'qualification', labelKey: 'profile.qualification', required: true },
    { key: 'specialty', labelKey: 'profile.specialty', required: true },
    { key: 'yearsOfExperience', labelKey: 'profile.experience', required: true, kind: 'number' },
  ],
  CAREGIVER: [
    { key: 'skills', labelKey: 'account.skills', required: false, kind: 'textarea' },
    { key: 'certifications', labelKey: 'account.certifications', required: false, kind: 'textarea' },
    { key: 'yearsOfExperience', labelKey: 'profile.experience', required: true, kind: 'number' },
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
    ...(detail.doctor ?? {}), ...(detail.staff ?? {}), ...(detail.nurse ?? {}), ...(detail.caregiver ?? {}),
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

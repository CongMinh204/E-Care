import type { Role } from '../../types/auth'
import type { AccountDetail, AccountInput, AccountSummary, CreatedAccount } from '../../types/account'
import { apiRequest } from '../client'

/** The Administrator manages Staff accounts (UC-06); Staff manage Doctor and Caregiver accounts (UC-64). */
function base(role: Role): string {
  return role === 'ADMINISTRATOR' ? '/api/v1/admin/accounts' : '/api/v1/staff/accounts'
}

/** Accounts the logged-in user may manage. Filtering is done in the screen. */
export function listAccounts(role: Role): Promise<AccountSummary[]> {
  return apiRequest<AccountSummary[]>(base(role))
}

export function fetchAccount(role: Role, userId: number): Promise<AccountDetail> {
  return apiRequest<AccountDetail>(`${base(role)}/${userId}`)
}

/** Creates the account; the answer holds the temporary password, shown once. */
export function createAccount(role: Role, input: AccountInput): Promise<CreatedAccount> {
  return apiRequest<CreatedAccount>(base(role), { method: 'POST', body: input })
}

export function updateAccount(role: Role, userId: number, input: AccountInput): Promise<AccountDetail> {
  return apiRequest<AccountDetail>(`${base(role)}/${userId}`, { method: 'PUT', body: input })
}

export function setAccountLocked(role: Role, userId: number, locked: boolean): Promise<AccountDetail> {
  return apiRequest<AccountDetail>(`${base(role)}/${userId}/${locked ? 'lock' : 'unlock'}`, { method: 'POST' })
}

/** Sets the password of an account to the default the back end is configured with (for testing). */
export function resetAccountPassword(role: Role, userId: number): Promise<AccountDetail> {
  return apiRequest<AccountDetail>(`${base(role)}/${userId}/reset-password`, { method: 'POST' })
}

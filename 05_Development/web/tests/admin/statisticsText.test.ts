import { describe, expect, it } from 'vitest'
import type { StatCase } from '../../src/api/admin/statistics'
import {
  accountLink, actionLine, auditLogLink, caseDescription, caseTitle, eventLine, objectLine, whoLine,
} from '../../src/admin/statisticsText'

function make(partial: Partial<StatCase>): StatCase {
  return {
    category: 'PASSWORD_GUESSING', at: '2026-12-15T06:15:00', logId: 48286, action: 'LOGIN_FAILED',
    actorName: null, actorRole: null, accountId: 7, subjectName: 'Hoàng Thị Nga', subjectPhone: '0900000002',
    subjectRole: 'STAFF', knownAccount: true, patientLabel: null, ip: '203.0.113.77', count: 5, windowMinutes: 5,
    distinctAccounts: null, loggedInAfter: false, logText: 'LOGIN_FAILED x5', ...partial,
  }
}

describe('statistics sentences', () => {
  it('describes password guessing of a known account', () => {
    const c = make({})
    expect(caseTitle(c)).toBe('Hoàng Thị Nga (nhân viên): 5 lần sai trong 5 phút')
    expect(eventLine(c)).toBe('5 lần sai trong 5 phút')
    expect(whoLine(c)).toBe('Hoàng Thị Nga (nhân viên)')
    expect(actionLine(c)).toBe('LOGIN_FAILED x5')
    expect(caseDescription(c)).toBe('Một tài khoản bị nhập sai mật khẩu 5 lần trong 5 phút.')
  })

  it('says when the account got in afterwards', () => {
    const c = make({ count: 8, loggedInAfter: true })
    expect(eventLine(c)).toBe('8 lần sai, sau đó đăng nhập được')
    expect(caseDescription(c)).toContain('đăng nhập thành công')
  })

  it('names a typed name that has no account', () => {
    const c = make({ accountId: null, knownAccount: false, subjectName: '0900***001', subjectPhone: null, subjectRole: null })
    expect(whoLine(c)).toBe('0900***001 (không có tài khoản)')
    expect(accountLink(c)).toBeNull()
  })

  it('describes one IP and a change', () => {
    const ip = make({ category: 'IP_MANY_ACCOUNTS', accountId: null, subjectName: null, count: 9, distinctAccounts: 4 })
    expect(caseTitle(ip)).toBe('IP 203.0.113.77: thử 4 tài khoản trong 5 phút')
    expect(objectLine(ip)).toBe('Địa chỉ IP 203.0.113.77')
    const lock = make({
      category: 'ACCOUNT_LOCK_CHANGE', action: 'ACCOUNT_LOCK', actorName: 'Quản trị viên', actorRole: 'ADMINISTRATOR',
      subjectName: 'BS Thu Nghiem', subjectRole: 'DOCTOR', count: null, logText: 'Locked account',
    })
    expect(caseTitle(lock)).toBe('Quản trị viên khóa tài khoản BS Thu Nghiem (bác sĩ)')
    const doctor = make({
      category: 'DOCTOR_CHANGE', action: 'RESPONSIBLE_DOCTOR_CHANGE', actorName: 'Nhân viên trung tâm',
      accountId: null, subjectName: null, patientLabel: 'BN000016 · Cong minh',
    })
    expect(eventLine(doctor)).toBe('đổi bác sĩ phụ trách của BN000016 · Cong minh')
  })
})

describe('statistics links', () => {
  it('filters the audit log by account, ip or patient and keeps the period', () => {
    expect(auditLogLink(make({}), '2026-12-08', '2026-12-15'))
      .toBe('/admin/audit-log?action=LOGIN_FAILED&from=2026-12-08&to=2026-12-15&accountId=7')
    expect(auditLogLink(make({ category: 'IP_MANY_ACCOUNTS', accountId: null }), '2026-12-08', '2026-12-15'))
      .toContain('ip=203.0.113.77')
    const doctor = make({ category: 'DOCTOR_CHANGE', action: 'RESPONSIBLE_DOCTOR_CHANGE', accountId: null, patientLabel: 'BN000016 · Cong minh' })
    expect(auditLogLink(doctor, '2026-12-08', '2026-12-15')).toContain('patient=BN000016')
  })

  it('opens the accounts screen on the account, but not for another administrator', () => {
    expect(accountLink(make({}))).toBe('/admin/accounts?q=0900000002')
    expect(accountLink(make({ subjectRole: 'ADMINISTRATOR' }))).toBeNull()
  })
})

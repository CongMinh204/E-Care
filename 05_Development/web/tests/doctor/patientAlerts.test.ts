import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  acknowledgePatientAlert, fetchDoctorPatients, fetchPatientAlert, fetchPatientAlerts, resolvePatientAlert,
} from '../../src/api/doctor/patients'

const fetchMock = vi.fn<typeof fetch>()
const alert = {
  alertId: 101, patientId: 7, patientCode: 'TEST-007', patientName: 'Test Patient',
  title: 'SpO₂ thấp', message: 'Saved alert details', severity: 'WARNING', state: 'ACKNOWLEDGED',
  triggeredAt: '2026-12-12T00:30:00',
}

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('localStorage', { getItem: () => null })
})
afterEach(() => vi.unstubAllGlobals())

describe('patient-list database API', () => {
  it('loads assigned summaries without requesting a live watch', async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, payload: [] }))
    expect(await fetchDoctorPatients()).toEqual([])
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/doctor\/patients$/)
  })

  it('maps persisted severity/state and keeps the original timestamp and patient', async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, payload: [alert] }))
    expect(await fetchPatientAlerts('7')).toEqual([{
      id: 101, patient: { id: '7', code: 'TEST-007', name: 'Test Patient' },
      title: 'SpO₂ thấp', at: '2026-12-12T00:30:00', severity: 'WARNING', status: 'ACKNOWLEDGED',
      facts: [{ kind: 'reading', label: 'Chi tiết', value: 'Saved alert details' }], note: '',
    }])
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/doctor\/patients\/7\/alerts$/)
  })

  it('reads a selected resolved alert directly instead of falling back to another open alert', async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, payload: {
      ...alert, severity: 'CRITICAL', state: 'RESOLVED', resolutionNote: 'Saved note',
    } }))
    expect(await fetchPatientAlert('7', 101)).toMatchObject({
      id: 101, severity: 'CRITICAL', status: 'RESOLVED', note: 'Saved note',
    })
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/doctor\/patients\/7\/alerts\/101$/)
  })

  it('acknowledges a database alert through the patient-scoped endpoint, not /watch', async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, payload: alert }))
    expect(await acknowledgePatientAlert('7', 101)).toMatchObject({ id: 101, status: 'ACKNOWLEDGED' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/doctor\/patients\/7\/alerts\/101\/acknowledge$/)
    expect(fetchMock.mock.calls[0][1]?.method).toBe('POST')
  })

  it('resolves a database alert with a trimmed note and uses the returned DTO', async () => {
    fetchMock.mockResolvedValue(Response.json({ success: true, payload: { ...alert, state: 'RESOLVED' } }))
    expect(await resolvePatientAlert('7', 101, '  Follow up  ')).toMatchObject({ id: 101, status: 'RESOLVED' })
    expect(fetchMock).toHaveBeenCalledTimes(1)
    const [url, request] = fetchMock.mock.calls[0]
    expect(url).toMatch(/\/api\/v1\/doctor\/patients\/7\/alerts\/101\/resolve$/)
    expect(request?.method).toBe('POST')
    expect(JSON.parse(request?.body as string)).toEqual({ note: 'Follow up' })
  })

  it.each([401, 403, 404, 409, 500])('keeps HTTP %s distinct from no alerts', async status => {
    fetchMock.mockResolvedValue(Response.json({ success: false, code: 'TEST_ERROR' }, { status }))
    await expect(fetchPatientAlerts('7')).rejects.toMatchObject({ status })
  })

  it('keeps network failures distinct from an empty patient list', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))
    await expect(fetchDoctorPatients()).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })
})

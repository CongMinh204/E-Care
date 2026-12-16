import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchLatestVitals, fetchLatestExamVitals } from '../../src/api/doctor/medicalRecord'

const fetchMock = vi.fn<typeof fetch>()

beforeEach(() => {
  fetchMock.mockReset()
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('localStorage', { getItem: () => null })
})

afterEach(() => vi.unstubAllGlobals())

describe.each([
  ['watch', fetchLatestVitals, 'latest'],
  ['examination', fetchLatestExamVitals, 'latest-exam'],
])('latest saved %s patient vitals', (_source, fetchReading, endpoint) => {
  it('reads the requested patient’s saved values and original measurement time', async () => {
    const reading = {
      patientId: 7, heartRate: 78, spo2: 96.5, measuredAt: '2026-12-03T08:25:00',
    }
    fetchMock.mockResolvedValue(Response.json({ success: true, payload: reading }))

    expect(await fetchReading('7')).toEqual(reading)
    expect(fetchMock.mock.calls[0][0]).toMatch(new RegExp(`/api/v1/patients/7/vitals/${endpoint}$`))
    expect(fetchMock).toHaveBeenCalledTimes(1)
  })

  it.each([
    { success: true, payload: null },
    { success: true },
  ])('normalizes an absent measurement to null', async (response) => {
    fetchMock.mockResolvedValue(Response.json(response))

    expect(await fetchReading('7')).toBeNull()
  })

  it('does not invent a missing metric from a different measurement', async () => {
    const reading = { patientId: 7, spo2: 95.5, measuredAt: '2026-12-04T09:00:00' }
    fetchMock.mockResolvedValue(Response.json({ success: true, payload: reading }))

    expect(await fetchReading('7')).toEqual(reading)
  })

  it.each([401, 403, 404, 500])('keeps HTTP %s distinct from no measurement', async (status) => {
    fetchMock.mockResolvedValue(Response.json({
      success: false, code: status === 403 ? 'FORBIDDEN' : 'TEST_ERROR',
    }, { status }))

    await expect(fetchReading('7')).rejects.toMatchObject({ status })
  })

  it('keeps a network error distinct from no measurement', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(fetchReading('7')).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
  })
})

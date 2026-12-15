import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchMedicationAdherence } from '../../src/api/doctor/prescription'

const fetchMock = vi.fn<typeof fetch>()
beforeEach(() => {
  fetchMock.mockReset()
  fetchMock.mockResolvedValue(Response.json({ success: true, payload: { totalDoses: 0 } }))
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('localStorage', { getItem: () => null })
})
afterEach(() => vi.unstubAllGlobals())

describe('prescription adherence API', () => {
  it('asks for actual all-time history without an artificial from date', async () => {
    await fetchMedicationAdherence('7', '', '2026-12-12T23:59:59', true)
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.pathname).toBe('/api/v1/patients/7/medication-adherence')
    expect(url.searchParams.get('allTime')).toBe('true')
    expect(url.searchParams.get('to')).toBe('2026-12-12T23:59:59')
    expect(url.searchParams.has('from')).toBe(false)
  })

  it('retains the explicit from/to call contract', async () => {
    await fetchMedicationAdherence('7', '2026-12-06T00:00:00', '2026-12-12T23:59:59')
    const url = new URL(String(fetchMock.mock.calls[0][0]))
    expect(url.searchParams.get('from')).toBe('2026-12-06T00:00:00')
    expect(url.searchParams.get('to')).toBe('2026-12-12T23:59:59')
    expect(url.searchParams.has('allTime')).toBe(false)
  })
})

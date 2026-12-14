import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { fetchMedicalRecordPdf, openMedicalRecordPdf } from '../../src/api/doctor/medicalRecord'

const fetchMock = vi.fn<typeof fetch>()
let tab: { location: { href: string }; close: ReturnType<typeof vi.fn>; opener: unknown }
let open: ReturnType<typeof vi.fn>
let click: ReturnType<typeof vi.fn>
let link: { href: string; download: string; click: ReturnType<typeof vi.fn> }

beforeEach(() => {
  vi.useFakeTimers()
  fetchMock.mockReset()
  tab = { location: { href: 'about:blank' }, close: vi.fn(), opener: {} }
  open = vi.fn(() => tab)
  click = vi.fn()
  link = { href: '', download: '', click }
  vi.stubGlobal('fetch', fetchMock)
  vi.stubGlobal('localStorage', { getItem: () => 'test-bearer-token' })
  vi.stubGlobal('window', { open })
  vi.stubGlobal('document', { createElement: () => link })
  vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:medical-record')
  vi.spyOn(URL, 'revokeObjectURL').mockImplementation(() => {})
})

afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); vi.unstubAllGlobals() })

describe('medical record PDF', () => {
  it('fetches the patient PDF with Bearer authorization outside the URL', async () => {
    fetchMock.mockResolvedValue(new Response('%PDF-1.4', { headers: { 'Content-Type': 'application/pdf' } }))
    const result = await fetchMedicalRecordPdf('7')
    expect(result.type).toBe('application/pdf')
    expect(fetchMock.mock.calls[0][0]).toMatch(/\/api\/v1\/patients\/7\/medical-record.pdf$/)
    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ Authorization: 'Bearer test-bearer-token' })
    expect(String(fetchMock.mock.calls[0][0])).not.toContain('test-bearer-token')
  })

  it('reserves a tab before the response and navigates it to the file', async () => {
    let release!: (response: Response) => void
    fetchMock.mockReturnValue(new Promise(resolve => { release = resolve }))
    const opening = openMedicalRecordPdf('7')
    expect(open).toHaveBeenCalledWith('', '_blank')
    expect(tab.location.href).toBe('about:blank')
    release(new Response('%PDF-1.4'))
    await opening
    expect(tab.location.href).toBe('blob:medical-record')
    expect(tab.opener).toBeNull()
    expect(click).not.toHaveBeenCalled()
    await vi.advanceTimersByTimeAsync(60_000)
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:medical-record')
  })

  it('downloads the patient filename when the browser blocks a new tab', async () => {
    open.mockReturnValue(null)
    fetchMock.mockResolvedValue(new Response('%PDF-1.4'))
    await openMedicalRecordPdf('19')
    expect(link.download).toBe('benh-an-ngoai-tru-19.pdf')
    expect(link.href).toBe('blob:medical-record')
    expect(click).toHaveBeenCalledOnce()
  })

  it.each([401, 403, 404])('closes its blank tab on HTTP %s without downloading', async status => {
    fetchMock.mockResolvedValue(Response.json({ success: false, code: 'RECORD_ERROR' }, { status }))
    await expect(openMedicalRecordPdf('7')).rejects.toMatchObject({ status, code: 'RECORD_ERROR' })
    expect(tab.close).toHaveBeenCalledOnce()
    expect(URL.createObjectURL).not.toHaveBeenCalled()
    expect(click).not.toHaveBeenCalled()
  })

  it('closes its blank tab on a network error', async () => {
    fetchMock.mockRejectedValue(new TypeError('Network failed'))
    await expect(openMedicalRecordPdf('7')).rejects.toMatchObject({ code: 'NETWORK_ERROR' })
    expect(tab.close).toHaveBeenCalledOnce()
  })
})

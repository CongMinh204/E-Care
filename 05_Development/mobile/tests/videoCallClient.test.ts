import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const fake = vi.hoisted(() => ({ incoming: vi.fn(), get: vi.fn(), accept: vi.fn(), decline: vi.fn(), browser: vi.fn() }))
vi.mock('../src/api/elderly/videoCalls', () => ({ fetchIncomingVideoInvitation: fake.incoming, getVideoInvitation: fake.get, acceptVideoInvitation: fake.accept, declineVideoInvitation: fake.decline }))
vi.mock('expo-web-browser', () => ({ openBrowserAsync: fake.browser }))
import { createVideoReceiver, openVideoRoom } from '../src/elderly/videoCallClient'
import type { VideoInvitation } from '../src/api/elderly/videoCalls'
const pending: VideoInvitation = { invitationId: 'i1', patientId: 5, doctorName: 'Doctor', status: 'PENDING',
  invitationExpiresAt: '2026-12-14T10:01:00Z', roomExpiresAt: '2026-12-14T12:00:00Z' }
const accepted: VideoInvitation = { ...pending, status: 'ACCEPTED', roomUrl: 'https://meet.jit.si/ecare-0123456789abcdef0123456789abcdef' }
beforeEach(() => { vi.useFakeTimers(); vi.setSystemTime(new Date('2026-12-14T10:00:00Z')); vi.clearAllMocks()
  fake.incoming.mockResolvedValue(pending); fake.get.mockResolvedValue(accepted); fake.accept.mockResolvedValue(accepted)
  fake.decline.mockResolvedValue({ ...pending, status: 'DECLINED' }); fake.browser.mockResolvedValue({ type: 'opened' }) })
afterEach(() => vi.useRealTimers())
it('opens only trusted HTTPS rooms using the browser API', async () => {
  await openVideoRoom(accepted.roomUrl!)
  expect(fake.browser).toHaveBeenCalledWith(accepted.roomUrl, expect.any(Object))
  for (const url of ['jitsi-meet://room', 'http://meet.jit.si/room', 'https://evil.example/room', 'https://meet.jit.si@evil.example/room', 'https://user:pass@meet.jit.si/room']) await expect(openVideoRoom(url)).rejects.toThrow()
  expect(fake.browser).toHaveBeenCalledTimes(1)
})
it('polls only while visible and never overlaps requests', async () => {
  const changed = vi.fn(), receiver = createVideoReceiver(changed)
  receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ invitation: pending }))
  receiver.setActive(false); await vi.advanceTimersByTimeAsync(10000); expect(fake.incoming).toHaveBeenCalledTimes(1)
  receiver.setActive(true); await vi.advanceTimersByTimeAsync(0); expect(fake.incoming).toHaveBeenCalledTimes(2)
  receiver.dispose()
})
it('accepts once before opening and never treats opening as connected', async () => {
  const changed = vi.fn(), receiver = createVideoReceiver(changed); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  await Promise.all([receiver.accept(), receiver.accept()])
  expect(fake.accept).toHaveBeenCalledTimes(1); expect(fake.browser).toHaveBeenCalledTimes(1)
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ accepted, invitation: null, busy: false }))
  receiver.setActive(false); receiver.dispose(); expect(fake.decline).not.toHaveBeenCalled()
})
it('keeps an accepted invitation when browser launch fails and reauthorizes retry', async () => {
  fake.browser.mockRejectedValueOnce(new Error('browser missing'))
  const changed = vi.fn(), receiver = createVideoReceiver(changed); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0); await receiver.accept()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ accepted, error: 'Không mở được phòng gọi. Bác hãy thử lại.' }))
  await receiver.reopen(); expect(fake.get).toHaveBeenCalledWith('i1'); expect(fake.accept).toHaveBeenCalledTimes(1)
  expect(fake.browser).toHaveBeenCalledTimes(2); receiver.dispose()
})
it('ignores incoming data that completes after logout', async () => {
  let resolve!: (value: VideoInvitation) => void
  fake.incoming.mockReturnValue(new Promise(r => { resolve = r }))
  const changed = vi.fn(), receiver = createVideoReceiver(changed); receiver.setActive(true); receiver.dispose()
  const count = changed.mock.calls.length; resolve(pending); await vi.advanceTimersByTimeAsync(0)
  expect(changed).toHaveBeenCalledTimes(count)
})
it('never opens a late acceptance after disposal', async () => {
  let resolve!: (value: VideoInvitation) => void
  fake.accept.mockReturnValue(new Promise(r => { resolve = r }))
  const receiver = createVideoReceiver(vi.fn()); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  const accepting = receiver.accept(); receiver.dispose(); resolve(accepted); await accepting
  expect(fake.browser).not.toHaveBeenCalled()
})
it('does not open a pending acceptance while the user has moved to another app', async () => {
  let resolve!: (value: VideoInvitation) => void
  fake.accept.mockReturnValue(new Promise(r => { resolve = r }))
  const receiver = createVideoReceiver(vi.fn()); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  const accepting = receiver.accept(); receiver.setActive(false); resolve(accepted); await accepting
  expect(fake.browser).not.toHaveBeenCalled(); receiver.dispose()
})
it('declines without launching and keeps errors visible until retry', async () => {
  const changed = vi.fn(), receiver = createVideoReceiver(changed); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  await receiver.decline(); expect(fake.browser).not.toHaveBeenCalled()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ invitation: null }))
  fake.incoming.mockRejectedValueOnce(new Error('offline')); await receiver.refresh()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ error: expect.any(String) }))
  const count = fake.incoming.mock.calls.length; await vi.advanceTimersByTimeAsync(10000); expect(fake.incoming).toHaveBeenCalledTimes(count)
  receiver.dispose()
})
it('displays an incoming null payload as no invitation', async () => {
  fake.incoming.mockResolvedValue(undefined)
  const changed = vi.fn(), receiver = createVideoReceiver(changed); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ invitation: null, error: '' })); receiver.dispose()
})
it('does not accept after the invitation deadline', async () => {
  const receiver = createVideoReceiver(vi.fn()); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  vi.setSystemTime(new Date('2026-12-14T10:01:00Z')); await receiver.accept()
  expect(fake.accept).not.toHaveBeenCalled(); expect(fake.browser).not.toHaveBeenCalled(); receiver.dispose()
})
it('does not reopen an expired accepted room', async () => {
  const receiver = createVideoReceiver(vi.fn()); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0); await receiver.accept()
  fake.browser.mockClear(); vi.setSystemTime(new Date('2026-12-14T12:00:00Z')); await receiver.reopen()
  expect(fake.browser).not.toHaveBeenCalled(); receiver.dispose()
})

it('does not auto-open a late acceptance after leaving and returning to E-Care', async () => {
  let resolve!: (value: VideoInvitation) => void
  fake.accept.mockReturnValue(new Promise(r => { resolve = r }))
  const changed = vi.fn(), receiver = createVideoReceiver(changed)
  receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  const accepting = receiver.accept()
  receiver.setActive(false); receiver.setActive(true); resolve(accepted); await accepting
  expect(fake.browser).not.toHaveBeenCalled()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ accepted, busy: false }))
  await receiver.reopen(); expect(fake.browser).toHaveBeenCalledTimes(1); receiver.dispose()
})
it('does not auto-open a late room lookup after leaving and returning', async () => {
  const receiver = createVideoReceiver(vi.fn()); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0); await receiver.accept()
  fake.browser.mockClear()
  let resolve!: (value: VideoInvitation) => void
  fake.get.mockReturnValue(new Promise(r => { resolve = r }))
  const reopening = receiver.reopen()
  receiver.setActive(false); receiver.setActive(true); resolve(accepted); await reopening
  expect(fake.browser).not.toHaveBeenCalled(); receiver.dispose()
})
it('browser dismissal is normal while a locked browser is a recoverable launch failure', async () => {
  fake.browser.mockResolvedValueOnce({ type: 'cancel' })
  await expect(openVideoRoom(accepted.roomUrl!)).resolves.toBeUndefined()
  fake.browser.mockResolvedValueOnce({ type: 'locked' })
  await expect(openVideoRoom(accepted.roomUrl!)).rejects.toThrow()
})

it('clears a cancelled invitation when a decline loses the server race', async () => {
  const { ApiError } = await import('../src/api/client')
  fake.decline.mockRejectedValueOnce(new ApiError(409, 'VIDEO_CALL_EXPIRED'))
  const changed = vi.fn(), receiver = createVideoReceiver(changed); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  await receiver.decline()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ invitation: null, error: expect.any(String), busy: false }))
  receiver.dispose()
})
it('allows closing an offline invitation without hiding the retry error or trapping navigation', async () => {
  fake.decline.mockRejectedValueOnce(new Error('offline'))
  const changed = vi.fn(), receiver = createVideoReceiver(changed); receiver.setActive(true); await vi.advanceTimersByTimeAsync(0)
  await receiver.decline(); receiver.dismiss()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ invitation: null, error: 'Không kết nối được máy chủ. Bác hãy kiểm tra Wi-Fi và thử lại.' }))
  const count = fake.incoming.mock.calls.length; await vi.advanceTimersByTimeAsync(10000)
  expect(fake.incoming).toHaveBeenCalledTimes(count); receiver.dispose()
})

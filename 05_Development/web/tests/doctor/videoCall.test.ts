import { afterEach, beforeEach, expect, it, vi } from 'vitest'
const api = vi.hoisted(() => ({ start: vi.fn(), get: vi.fn(), cancel: vi.fn() }))
vi.mock('../../src/api/doctor/videoCalls', () => ({ startVideoCall: api.start, getVideoCall: api.get, cancelVideoInvitation: api.cancel }))
import { createVideoInvitation } from '../../src/doctor/videoCallClient'
import type { VideoInvitation } from '../../src/api/doctor/videoCalls'
const pending: VideoInvitation = { invitationId: 'i1', patientId: 5, doctorName: 'Doctor', status: 'PENDING',
  invitationExpiresAt: '2026-12-14T10:01:00Z', roomExpiresAt: '2026-12-14T12:00:00Z', roomUrl: 'https://meet.jit.si/ecare-0123456789abcdef0123456789abcdef' }
beforeEach(() => { vi.useFakeTimers(); vi.clearAllMocks(); api.start.mockResolvedValue(pending); api.get.mockResolvedValue(pending); api.cancel.mockResolvedValue({ ...pending, status: 'CANCELLED' }) })
afterEach(() => { vi.useRealTimers() })
it('coalesces start and does not create an invitation during a StrictMode cleanup', async () => {
  const cancelled = createVideoInvitation(5, vi.fn()); const first = cancelled.start(); cancelled.dispose(); await first
  expect(api.start).not.toHaveBeenCalled()
  const onState = vi.fn(), session = createVideoInvitation(5, onState)
  await Promise.all([session.start(), session.start()])
  expect(api.start).toHaveBeenCalledTimes(1)
  expect(onState).toHaveBeenLastCalledWith(expect.objectContaining({ invitation: pending, error: '' }))
  session.dispose()
})
it('cancels a pending invitation that arrives after closing without publishing it', async () => {
  let resolve!: (value: VideoInvitation) => void
  api.start.mockReturnValue(new Promise(r => { resolve = r }))
  const changed = vi.fn(), session = createVideoInvitation(5, changed)
  const starting = session.start(); await Promise.resolve(); session.dispose(); const count = changed.mock.calls.length
  resolve(pending); await starting
  expect(api.cancel).toHaveBeenCalledWith('i1'); expect(changed).toHaveBeenCalledTimes(count)
})
it('does not cancel accepted rooms when the dialog closes', async () => {
  api.get.mockResolvedValue({ ...pending, status: 'ACCEPTED' })
  const session = createVideoInvitation(5, vi.fn()); await session.start(); await session.refresh(); session.dispose()
  expect(api.cancel).not.toHaveBeenCalled()
})
it('pauses polling while hidden and immediately revalidates the room on return', async () => {
  const changed = vi.fn(), session = createVideoInvitation(5, changed)
  await session.start(); session.setVisible(false); await vi.advanceTimersByTimeAsync(8000)
  expect(api.get).not.toHaveBeenCalled()
  api.get.mockResolvedValue({ ...pending, status: 'CANCELLED', roomUrl: undefined })
  session.setVisible(true); await vi.advanceTimersByTimeAsync(0)
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ invitation: expect.objectContaining({ status: 'CANCELLED' }) }))
  session.dispose()
})
it('does not overlap polls and ignores a result from before a visibility change', async () => {
  let resolve!: (value: VideoInvitation) => void
  api.get.mockReturnValue(new Promise(r => { resolve = r }))
  const changed = vi.fn(), session = createVideoInvitation(5, changed); await session.start()
  const refreshing = session.refresh(); await session.refresh(); expect(api.get).toHaveBeenCalledTimes(1)
  session.setVisible(false); session.setVisible(true); const count = changed.mock.calls.length
  resolve({ ...pending, status: 'ACCEPTED' }); await refreshing
  expect(changed).toHaveBeenCalledTimes(count)
  session.dispose()
})
it('shows fetch errors and waits for an explicit retry', async () => {
  api.get.mockRejectedValueOnce(new Error('offline'))
  const changed = vi.fn(), session = createVideoInvitation(5, changed); await session.start(); await session.refresh()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ error: expect.any(String), loading: false }))
  await vi.advanceTimersByTimeAsync(10000); expect(api.get).toHaveBeenCalledTimes(1)
  api.get.mockResolvedValue(pending); await session.refresh()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ error: '' })); session.dispose()
})
it('displays a cancellation failure rather than pretending it succeeded', async () => {
  api.cancel.mockRejectedValueOnce(new Error('offline'))
  const changed = vi.fn(), session = createVideoInvitation(5, changed); await session.start(); await session.cancel()
  expect(changed).toHaveBeenLastCalledWith(expect.objectContaining({ invitation: pending, error: expect.any(String) }))
  session.dispose()
})

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

describe('API client response contract', () => {
  let client: typeof import('../../src/api/client')
  let storage: Map<string, string>
  const fetchMock = vi.fn<typeof fetch>()

  beforeEach(async () => {
    vi.resetModules()
    fetchMock.mockReset()
    storage = new Map()
    vi.stubEnv('VITE_API_URL', 'https://api.example.test/')
    vi.stubGlobal('fetch', fetchMock)
    vi.stubGlobal('localStorage', {
      getItem: (key: string) => storage.get(key) ?? null,
      setItem: (key: string, value: string) => storage.set(key, value),
      removeItem: (key: string) => storage.delete(key),
      clear: () => storage.clear(),
      key: (index: number) => [...storage.keys()][index] ?? null,
      get length() { return storage.size },
    })
    client = await import('../../src/api/client')
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.unstubAllEnvs()
  })

  it.each([
    { patientId: 7, chronicConditions: [{ conditionId: 3 }] },
    [{ patientId: 7 }],
    [],
    false,
    0,
  ])('returns the payload without the envelope: %j', async (payload) => {
    fetchMock.mockResolvedValue(Response.json({ success: true, message: 'Request successful', payload }))

    expect(await client.apiRequest('/api/v1/patients')).toEqual(payload)
  })

  it('returns undefined for 204 without trying to parse JSON', async () => {
    const response = new Response(null, { status: 204 })
    const parse = vi.spyOn(response, 'json')
    fetchMock.mockResolvedValue(response)

    expect(await client.apiRequest('/api/v1/auth/logout', { method: 'POST' })).toBeUndefined()
    expect(parse).not.toHaveBeenCalled()
  })

  it('preserves status, code and validation field errors', async () => {
    fetchMock.mockResolvedValue(Response.json({
      success: false,
      code: 'VALIDATION_ERROR',
      message: 'Invalid request',
      fieldErrors: { title: 'must not be blank', heightCm: 'must be greater than 0' },
    }, { status: 400 }))

    await expect(client.apiRequest('/api/v1/patients/7/medical-record')).rejects.toMatchObject({
      status: 400,
      code: 'VALIDATION_ERROR',
      fieldErrors: { title: 'must not be blank', heightCm: 'must be greater than 0' },
    })
  })

  it('preserves a business error without validation fields', async () => {
    fetchMock.mockResolvedValue(Response.json({
      success: false, code: 'NOT_FOUND', message: 'Requested resource was not found',
    }, { status: 404 }))

    await expect(client.apiRequest('/api/v1/patients/7')).rejects.toMatchObject({
      status: 404, code: 'NOT_FOUND',
    })
  })

  it('keeps UNKNOWN_ERROR when an error body is not JSON', async () => {
    fetchMock.mockResolvedValue(new Response('Bad gateway', { status: 502 }))

    await expect(client.apiRequest('/api/v1/patients')).rejects.toMatchObject({
      status: 502, code: 'UNKNOWN_ERROR',
    })
  })

  it('keeps UNKNOWN_ERROR when a JSON error has no code', async () => {
    fetchMock.mockResolvedValue(Response.json({ message: 'Failure' }, { status: 500 }))

    await expect(client.apiRequest('/api/v1/patients')).rejects.toMatchObject({
      status: 500, code: 'UNKNOWN_ERROR',
    })
  })

  it('converts fetch failures to NETWORK_ERROR', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'))

    await expect(client.apiRequest('/api/v1/patients')).rejects.toMatchObject({
      status: 0, code: 'NETWORK_ERROR',
    })
  })

  it('sends the token and serialized request only to authenticated calls', async () => {
    client.setToken('fake-test-token')
    fetchMock.mockResolvedValue(Response.json({ success: true, message: 'Updated successfully', payload: {} }))

    await client.apiRequest('/api/v1/patients/7/medical-record', { method: 'PUT', body: { bloodType: 'O' } })

    expect(fetchMock).toHaveBeenCalledWith('https://api.example.test/api/v1/patients/7/medical-record', {
      method: 'PUT',
      headers: { Authorization: 'Bearer fake-test-token', 'Content-Type': 'application/json' },
      body: '{"bloodType":"O"}',
    })
  })

  it('does not send a saved token to public login', async () => {
    client.setToken('fake-test-token')
    fetchMock.mockResolvedValue(Response.json({ success: true, message: 'Login successful', payload: {} }))

    await client.apiRequest('/api/v1/auth/login', { method: 'POST', auth: false, body: { identifier: 'test' } })

    expect(fetchMock.mock.calls[0][1]?.headers).toEqual({ 'Content-Type': 'application/json' })
  })

  it.each([
    { status: 401, auth: true, expectedCalls: 1 },
    { status: 401, auth: false, expectedCalls: 0 },
    { status: 403, auth: true, expectedCalls: 0 },
  ])('preserves unauthorized handling for $status, auth=$auth', async ({ status, auth, expectedCalls }) => {
    const handler = vi.fn()
    client.setUnauthorizedHandler(handler)
    fetchMock.mockResolvedValue(Response.json({
      success: false, message: 'Denied', code: status === 401 ? 'UNAUTHENTICATED' : 'FORBIDDEN',
    }, { status }))

    await expect(client.apiRequest('/api/v1/auth/me', { auth })).rejects.toBeInstanceOf(client.ApiError)
    expect(handler).toHaveBeenCalledTimes(expectedCalls)
  })

  it('keeps login and current-user callers receiving DTOs instead of envelopes', async () => {
    const auth = await import('../../src/api/common/auth')
    const user = { userId: 4, fullName: 'Test Doctor', email: null, phone: '0900000000', role: 'DOCTOR' }
    const login = { token: 'fake-test-token', expiresAt: '2026-12-08T12:00:00Z', user }
    fetchMock.mockResolvedValueOnce(Response.json({ success: true, message: 'Login successful', payload: login }))
      .mockResolvedValueOnce(Response.json({ success: true, message: 'Request successful', payload: user }))

    expect(await auth.login('0900000000', 'fake-test-password')).toEqual(login)
    expect(await auth.fetchCurrentUser()).toEqual(user)
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://api.example.test/api/v1/auth/login',
      'https://api.example.test/api/v1/auth/me',
    ])
  })

  it('logs out through the versioned endpoint without parsing a body', async () => {
    const auth = await import('../../src/api/common/auth')
    fetchMock.mockResolvedValue(new Response(null, { status: 204 }))

    expect(await auth.logout()).toBeUndefined()
    expect(fetchMock).toHaveBeenCalledWith('https://api.example.test/api/v1/auth/logout', {
      method: 'POST', headers: {}, body: undefined,
    })
  })
})

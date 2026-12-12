// Small fetch wrapper for the E-Care REST API.
// The address comes from EXPO_PUBLIC_API_URL (see .env.example). On a real phone use the
// computer's LAN address (for example http://192.168.1.10:8080), not localhost.

const API_URL = (process.env.EXPO_PUBLIC_API_URL ?? 'http://172.20.10.4:8080').replace(/\/$/, '')

/** Shared response envelope of the back end. */
interface ApiResponse<T> {
  success: boolean
  message: string
  payload: T
  code?: string
  fieldErrors?: Record<string, string>
}

/** Error from the API. `code` is the back-end error code, e.g. SLOT_NOT_AVAILABLE, or NETWORK_ERROR. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors?: Record<string, string>
  readonly payload?: unknown

  constructor(status: number, code: string, fieldErrors?: Record<string, string>, payload?: unknown) {
    super(code)
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
    this.payload = payload
  }
}

// The token is kept in memory for requests; AuthProvider loads and saves it (tokenStorage).
let currentToken: string | null = null

export function setRequestToken(token: string | null): void {
  currentToken = token
}

let unauthorizedHandler: (() => void) | null = null

/** Called when a logged-in request gets 401 (token expired or account locked). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

/** Full address of an API path, for downloads that do not go through fetch (for example a PDF file). */
export function apiUrl(path: string): string {
  return API_URL + path
}

/** The Authorization header of the logged-in user, for such downloads. */
export function authHeaders(): Record<string, string> {
  return currentToken ? { Authorization: `Bearer ${currentToken}` } : {}
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** false for public calls such as login: no token is sent. */
  auth?: boolean
}

/** Calls the API and returns the `payload` of the response envelope. */
export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth !== false
  const headers: Record<string, string> = { Accept: 'application/json' }
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  if (useAuth && currentToken) headers.Authorization = `Bearer ${currentToken}`

  let response: Response
  try {
    response = await fetch(API_URL + path, {
      method: options.method ?? 'GET',
      headers,
      body: options.body !== undefined ? JSON.stringify(options.body) : undefined,
    })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR')
  }

  if (!response.ok) {
    if (response.status === 401 && useAuth) unauthorizedHandler?.()
    let code = 'UNKNOWN_ERROR'
    let fieldErrors: Record<string, string> | undefined
    let payload: unknown
    try {
      const body = (await response.json()) as Partial<ApiResponse<unknown>>
      if (body.code) code = body.code
      fieldErrors = body.fieldErrors
      payload = body.payload
    } catch {
      // body is not JSON
    }
    throw new ApiError(response.status, code, fieldErrors, payload)
  }

  if (response.status === 204) return undefined as T
  const body = (await response.json()) as ApiResponse<T>
  return body.payload
}

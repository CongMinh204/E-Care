// Small fetch wrapper for the E-Care REST API.
// The address comes from VITE_API_URL (see .env.example).

const API_URL = ((import.meta.env.VITE_API_URL as string | undefined) ?? 'http://localhost:8080').replace(/\/$/, '')
const TOKEN_KEY = 'ecare.token'

interface ApiResponse<T> {
  success: boolean
  message: string
  payload: T
  code?: string
  fieldErrors?: Record<string, string>
}

/** Error from the API. `code` is the back-end error code, e.g. INVALID_CREDENTIALS, or NETWORK_ERROR. */
export class ApiError extends Error {
  readonly status: number
  readonly code: string
  readonly fieldErrors?: Record<string, string>
  readonly payload?: unknown
  readonly serverMessage?: string

  constructor(
    status: number,
    code: string,
    fieldErrors?: Record<string, string>,
    payload?: unknown,
    serverMessage?: string,
  ) {
    super(code)
    this.status = status
    this.code = code
    this.fieldErrors = fieldErrors
    this.payload = payload
    this.serverMessage = serverMessage
  }
}

export function getToken(): string | null {
  return localStorage.getItem(TOKEN_KEY)
}

export function setToken(token: string | null): void {
  if (token) localStorage.setItem(TOKEN_KEY, token)
  else localStorage.removeItem(TOKEN_KEY)
}

let unauthorizedHandler: (() => void) | null = null

/** Called when a logged-in request gets 401 (token expired or account locked). */
export function setUnauthorizedHandler(handler: (() => void) | null): void {
  unauthorizedHandler = handler
}

interface RequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'
  body?: unknown
  /** false for public calls such as login: no token is sent. */
  auth?: boolean
}

export async function apiRequest<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const useAuth = options.auth !== false
  const headers: Record<string, string> = {}
  if (options.body !== undefined) headers['Content-Type'] = 'application/json'
  const token = getToken()
  if (useAuth && token) headers.Authorization = `Bearer ${token}`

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
    throw await toApiError(response)
  }

  if (response.status === 204) return undefined as T
  const body = (await response.json()) as ApiResponse<T>
  return body.payload
}

/** A logged-in GET that returns a file (for example a PDF) instead of JSON. */
export async function apiBlob(path: string): Promise<Blob> {
  const token = getToken()
  let response: Response
  try {
    response = await fetch(API_URL + path, { headers: token ? { Authorization: `Bearer ${token}` } : {} })
  } catch {
    throw new ApiError(0, 'NETWORK_ERROR')
  }
  if (!response.ok) {
    if (response.status === 401) unauthorizedHandler?.()
    throw await toApiError(response)
  }
  return response.blob()
}

/** The error body {"code", "fieldErrors", "payload"} of a failed response as an ApiError. */
async function toApiError(response: Response): Promise<ApiError> {
  let code = 'UNKNOWN_ERROR'
  let fieldErrors: Record<string, string> | undefined
  let payload: unknown
  let serverMessage: string | undefined
  try {
    const body = (await response.json()) as Partial<ApiResponse<unknown>>
    if (body.code) code = body.code
    fieldErrors = body.fieldErrors
    payload = body.payload
    if (typeof body.message === 'string' && body.message.trim()) {
      serverMessage = body.message
    }
  } catch {
    // body is not JSON
  }
  return new ApiError(response.status, code, fieldErrors, payload, serverMessage)
}

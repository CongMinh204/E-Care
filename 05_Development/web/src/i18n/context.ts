import { createContext, useContext } from 'react'
import { ApiError } from '../api/client'
import { vi, type MessageKey } from './vi'

export type Language = 'vi' | 'en'

export interface I18nValue {
  language: Language
  setLanguage: (language: Language) => void
  /** Text of a key in the current language. */
  t: (key: MessageKey) => string
}

export const I18nContext = createContext<I18nValue | null>(null)

export function useI18n(): I18nValue {
  const value = useContext(I18nContext)
  if (!value) throw new Error('useI18n must be used inside <I18nProvider>')
  return value
}

/** Text key for an API error code (key "error.<CODE>"); unknown codes get a general message. */
export function errorKey(code: string): MessageKey {
  const key = `error.${code}`
  return key in vi ? (key as MessageKey) : 'error.UNKNOWN'
}

function isKey(key: string): key is MessageKey {
  return key in vi
}

/**
 * Exact text for an error: the field errors of a validation error, the message of a known code,
 * or for an unknown code the general message followed by the code, so the user can report it.
 */
export function errorText(t: (key: MessageKey) => string, err: unknown): string {
  if (!(err instanceof ApiError)) {
    const detail = err instanceof Error ? err.message : String(err)
    return `${t('error.UNKNOWN')} (${t('error.detail')}: ${detail})`
  }
  if (err.code === 'VALIDATION_ERROR' && err.fieldErrors) {
    const lines = Object.entries(err.fieldErrors).map(([field, message]) => {
      const key = `error.field.${field}`
      return isKey(key) ? t(key) : `${field}: ${message}`
    })
    if (lines.length > 0) return lines.join(' ')
  }
  const key = `error.${err.code}`
  if (isKey(key)) return t(key)
  return `${t('error.UNKNOWN')} (${t('error.code')}: ${err.code}, HTTP ${err.status})`
}

/** errorText for API errors; for other errors (checks done in the app), their own message. */
export function errorMessage(t: (key: MessageKey) => string, err: unknown): string {
  if (err instanceof ApiError) return errorText(t, err)
  return err instanceof Error && err.message ? err.message : errorText(t, err)
}

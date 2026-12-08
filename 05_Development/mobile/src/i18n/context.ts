import { createContext, useContext } from 'react'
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

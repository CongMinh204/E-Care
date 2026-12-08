import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { en } from './en'
import { I18nContext, type Language } from './context'
import { vi, type MessageKey } from './vi'

const LANGUAGE_KEY = 'ecare.lang'
const MESSAGES: Record<Language, Record<MessageKey, string>> = { vi, en }

function initialLanguage(): Language {
  return localStorage.getItem(LANGUAGE_KEY) === 'en' ? 'en' : 'vi'
}

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguageState] = useState<Language>(initialLanguage)

  const setLanguage = useCallback((next: Language) => {
    localStorage.setItem(LANGUAGE_KEY, next)
    document.documentElement.lang = next
    setLanguageState(next)
  }, [])

  const t = useCallback((key: MessageKey) => MESSAGES[language][key], [language])

  const value = useMemo(() => ({ language, setLanguage, t }), [language, setLanguage, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

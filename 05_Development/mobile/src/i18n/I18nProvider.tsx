import { useCallback, useMemo, useState, type ReactNode } from 'react'
import { I18nContext, type Language } from './context'
import { en } from './en'
import { vi, type MessageKey } from './vi'

const MESSAGES: Record<Language, Record<MessageKey, string>> = { vi, en }

export function I18nProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>('vi')
  const t = useCallback((key: MessageKey) => MESSAGES[language][key], [language])
  const value = useMemo(() => ({ language, setLanguage, t }), [language, t])
  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>
}

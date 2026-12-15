import { createContext, useContext } from 'react'

export interface HeaderSearchValue {
  /** Text in the header search box. It is cleared when the user opens another screen. */
  query: string
  setQuery: (query: string) => void
}

export const HeaderSearchContext = createContext<HeaderSearchValue | null>(null)

/** The header search box. Each screen decides what it filters with the text (or ignores it). */
export function useHeaderSearch(): HeaderSearchValue {
  const value = useContext(HeaderSearchContext)
  if (!value) throw new Error('useHeaderSearch must be used inside <WebLayout>')
  return value
}

/** Lower case without Vietnamese accents, so "quan" finds "Quân". */
export function normalizeSearch(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'D')
    .toLowerCase()
    .trim()
}

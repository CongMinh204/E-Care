// Input rules of the registration screens. They follow the back end (RegisterRequest), so a wrong value is
// caught on the phone before the request is sent.

/** BR-22: 8+ characters, an uppercase letter, a number, a special character. */
export const PASSWORD_RULE = /^(?=.*[A-Z])(?=.*\d)(?=.*[^A-Za-z0-9]).{8,}$/

export const isPhone = (value: string) => /^\d{10}$/.test(value)
export const isCccd = (value: string) => /^\d{12}$/.test(value)
export const isEmail = (value: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)

/** Keeps only digits and puts "/" in: 15031950 -> 15/03/1950. */
export function formatBirthInput(text: string): string {
  const digits = text.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 2) return digits
  if (digits.length <= 4) return `${digits.slice(0, 2)}/${digits.slice(2)}`
  return `${digits.slice(0, 2)}/${digits.slice(2, 4)}/${digits.slice(4)}`
}

/** "15/03/1950" -> "1950-03-15"; null when it is not a real date in the past (from 1900). */
export function parseBirthDate(text: string): string | null {
  const match = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  if (!match) return null
  const day = Number(match[1])
  const month = Number(match[2])
  const year = Number(match[3])
  const date = new Date(year, month - 1, day)
  const real = date.getFullYear() === year && date.getMonth() === month - 1 && date.getDate() === day
  if (!real || year < 1900 || date >= new Date()) return null
  return `${match[3]}-${match[2]}-${match[1]}`
}

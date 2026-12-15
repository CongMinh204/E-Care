/** Limit dialer links to plain voice numbers. Keep local leading zeroes. */
export function dialNumber(raw?: string | null): string | null {
  if (!raw || /[^0-9+ ()-]/.test(raw)) return null
  const number = raw.replace(/[ ()-]/g, '')
  return /^\+?[0-9]{8,15}$/.test(number) ? number : null
}

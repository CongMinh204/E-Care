/** Initials of the last two words of a name: "Trần Minh Quân" -> "MQ". */
export function initials(fullName: string): string {
  const words = fullName.trim().split(/\s+/).filter(Boolean)
  return words
    .slice(-2)
    .map((word) => word[0]?.toUpperCase() ?? '')
    .join('')
}

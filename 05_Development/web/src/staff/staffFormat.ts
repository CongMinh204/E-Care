const pad = (n: number) => String(n).padStart(2, '0');

// "Hôm nay 16:20" or "03/12 22:10"
export function fmtWhen(iso: string): string {
  const d = new Date(iso);
  const hm = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
  if (d.toDateString() === new Date().toDateString()) return `Hôm nay ${hm}`;
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${hm}`;
}

// "06/12 09:12" or "-"
export function fmtSync(iso: string | null): string {
  if (!iso) return '-';
  const d = new Date(iso);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

// "Nguyễn Thị Lan" -> "TL" (last two words)
export function initials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(-2)
    .map(p => p.charAt(0)).join('').toUpperCase();
}

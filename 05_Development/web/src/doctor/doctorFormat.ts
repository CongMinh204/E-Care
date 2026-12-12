const pad = (n: number) => String(n).padStart(2, '0');
const hm = (d: Date) => `${pad(d.getHours())}:${pad(d.getMinutes())}`;

// "Hôm nay 08:30", "Hôm qua 19:20", otherwise "28/11" ("28/11 08:12" with withTime)
export function fmtDay(iso: string, withTime: boolean): string {
  const d = new Date(iso);
  const now = new Date();
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (d.toDateString() === now.toDateString()) return `Hôm nay ${hm(d)}`;
  if (d.toDateString() === yesterday.toDateString()) return `Hôm qua ${hm(d)}`;
  const dm = `${pad(d.getDate())}/${pad(d.getMonth() + 1)}`;
  return withTime ? `${dm} ${hm(d)}` : dm;
}

// "06/12 16:20"
export function fmtShort(ms: number): string {
  const d = new Date(ms);
  return `${pad(d.getDate())}/${pad(d.getMonth() + 1)} ${hm(d)}`;
}

// "16h"
export const hourLabel = (ms: number): string => `${pad(new Date(ms).getHours())}h`;

// "Nguyễn Thị Lan" -> "TL" (last two words)
export function initials(name: string): string {
  return name.trim().split(/\s+/).filter(Boolean).slice(-2)
    .map(p => p.charAt(0)).join('').toUpperCase();
}

// Patient detail tabs; personal thresholds remain independent of care plans.
export const PATIENT_TABS = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'record', label: 'Hồ sơ y tế' },
  { key: 'rx', label: 'Đơn thuốc' },
  { key: 'history', label: 'Lịch sử khám' },
  { key: 'exam', label: 'Kết quả khám' },
  { key: 'notes', label: 'Ghi chú bác sĩ' },
  { key: 'thresholds', label: 'Ngưỡng cảnh báo' },
  { key: 'vitals', label: 'Chỉ số sinh tồn' },
] as const;
// The existing Staff tabs still consume the legacy plan key.
export type PatientTabKey = (typeof PATIENT_TABS)[number]['key'] | 'plan';

import type { ReactNode } from 'react';
import type { PatientRef } from '../api/staff/staffApi';
import type { PatientTabKey } from '../doctor/doctorFormat';
import { initials } from './staffFormat';
import '../css/staff.css';

// ---------- Small inline SVG icons ----------
type IconProps = { size?: number };
const base = (size: number) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
});

export const IconAlert = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}><path d="M12 3 2 20h20L12 3z" /><path d="M12 10v4" /><path d="M12 17.5h.01" /></svg>
);
export const IconCheck = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const IconDoc = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}><path d="M7 3h7l4 4v14H7z" /><path d="M14 3v4h4" /><path d="M10 13h5M10 17h5" /></svg>
);
export const IconPhone = ({ size = 20 }: IconProps) => (
  <svg {...base(size)}><rect x="7" y="2.5" width="10" height="19" rx="2.5" /><path d="M11 18.5h2" /></svg>
);
export const IconSearch = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><circle cx="11" cy="11" r="6.5" /><path d="m16 16 4.5 4.5" /></svg>
);
export const IconPlus = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><path d="M12 5v14M5 12h14" /></svg>
);

// ---------- Initials avatar ----------
const TONES = [
  { bg: '#E4ECFB', fg: '#1F5FD6' },
  { bg: '#FDEBCF', fg: '#B45F06' },
  { bg: '#ECE6FB', fg: '#6B4FC8' },
  { bg: '#DDF3E8', fg: '#16875A' },
];
function toneFor(name: string) {
  let h = 0;
  for (const ch of name) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return TONES[h % TONES.length] ?? { bg: '#E4ECFB', fg: '#1F5FD6' };
}

export function Avatar({ name }: { name: string }) {
  const t = toneFor(name);
  return (
    <span className="st-avatar" style={{ background: t.bg, color: t.fg }}>{initials(name)}</span>
  );
}

export function PatientCell({ patient }: { patient: PatientRef | null }) {
  if (!patient) return <span className="st-muted">Chưa gán</span>;
  return (
    <span className="st-patient">
      <Avatar name={patient.name} />
      <span>
        <strong>{patient.name}</strong>
        <small>{patient.code}</small>
      </span>
    </span>
  );
}

// ---------- Status chip ----------
export type Tone = 'red' | 'amber' | 'blue' | 'green' | 'grey';
export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`st-chip st-chip--${tone}`}><i />{children}</span>;
}

// ---------- Stat card ----------
export function StatCard({ tone, icon, label, value, note }:
  { tone: 'red' | 'blue' | 'green'; icon: ReactNode; label: string; value: number; note?: string }) {
  return (
    <div className="st-card st-stat">
      <span className={`st-stat__icon st-stat__icon--${tone}`}>{icon}</span>
      <div>
        <div className="st-stat__label">{label}</div>
        <div className="st-stat__value">{value}</div>
        {note && <div className="st-stat__note">{note}</div>}
      </div>
    </div>
  );
}

// ---------- Patient detail tabs ----------
const STAFF_PATIENT_TABS: { key: PatientTabKey; label: string }[] = [
  { key: 'overview', label: 'Tổng quan' },
  { key: 'record', label: 'Hồ sơ y tế' },
  { key: 'plan', label: 'Kế hoạch và ngưỡng' },
  { key: 'rx' as PatientTabKey, label: 'Đơn thuốc' },
  { key: 'exam' as PatientTabKey, label: 'Kết quả khám' },
  { key: 'notes', label: 'Ghi chú bác sĩ' },
  { key: 'vitals', label: 'Chỉ số sinh tồn' },
];

type PatientTabsProps = {
  active: PatientTabKey | string;
  onChange?: (key: PatientTabKey) => void;
};

export function PatientTabs({ active, onChange }: PatientTabsProps) {
  return (
    <div
      role="tablist"
      aria-label="Tab hồ sơ bệnh nhân"
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        gap: 6,
        marginBottom: 14,
        borderBottom: '1px solid #e2e8f0',
        paddingBottom: 8,
      }}
    >
      {STAFF_PATIENT_TABS.map((item) => {
        const isActive = active === item.key;
        return (
          <button
            key={item.key}
            type="button"
            role="tab"
            aria-selected={isActive}
            className={`st-pill ${isActive ? 'st-pill--on' : ''}`}
            onClick={() => onChange?.(item.key)}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
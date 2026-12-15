import type { ReactNode } from 'react';
import type { DoctorPatient } from '../api/doctor/doctorApi';
import { initials, PATIENT_TABS } from './doctorFormat';
import type { PatientTabKey } from './doctorFormat';
import '../css/doctor.css';

// ---------- Small inline SVG icons ----------
type IconProps = { size?: number };
const base = (size: number) => ({
  width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor',
  strokeWidth: 2, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const,
});
export const IconPulse = ({ size = 22 }: IconProps) => (
  <svg {...base(size)}><path d="M3 12h4l2.5-6 4 12 2.5-6H21" /></svg>
);
export const IconSliders = ({ size = 22 }: IconProps) => (
  <svg {...base(size)}><path d="M6 4v16M12 4v16M18 4v16" /><path d="M4 9h4M10 15h4M16 8h4" /></svg>
);
export const IconCheck = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><path d="m5 12.5 4.5 4.5L19 7.5" /></svg>
);
export const IconChat = ({ size = 18 }: IconProps) => (
  <svg {...base(size)}><path d="M4 5h16v11H9l-5 4z" /></svg>
);

// ---------- Avatar, chip ----------
export function Avatar({ name, size = 32 }: { name: string; size?: number }) {
  return (
    <span className="dr-avatar" style={{ width: size, height: size, fontSize: size * 0.37 }}>
      {initials(name)}
    </span>
  );
}

export type Tone = 'red' | 'amber' | 'blue' | 'green' | 'grey';
export function Chip({ tone, children }: { tone: Tone; children: ReactNode }) {
  return <span className={`dr-chip dr-chip--${tone}`}><i />{children}</span>;
}

// ---------- Patient profile header ----------
export function PatientHeader({ patient, onHandleAlert }:
  { patient: DoctorPatient; onHandleAlert?: () => void }) {
  const title = `${patient.gender === 'Nữ' ? 'Bà' : 'Ông'} ${patient.name}`;
  return (
    <div className="dr-card dr-phead">
      <Avatar name={patient.name} size={52} />
      <div className="dr-phead__info">
        <h2>{title}</h2>
        <p>
          {patient.code} · {patient.gender}
          {patient.age !== null && ` · ${patient.age} tuổi`} · Bác sĩ phụ trách: {patient.doctor || '-'}
        </p>
      </div>
      {patient.openAlerts > 0 && (
        <>
          <Chip tone="red">{patient.openAlerts} cảnh báo đang mở</Chip>
          <button type="button" className="dr-btn dr-btn--danger" onClick={onHandleAlert}>
            Xử lý cảnh báo
          </button>
        </>
      )}
    </div>
  );
}

// ---------- Patient profile tabs ----------
export function PatientTabs({ active, onChange }:
  { active: PatientTabKey; onChange?: (key: PatientTabKey) => void }) {
  return (
    <nav className="dr-tabs" aria-label="Hồ sơ bệnh nhân">
      {PATIENT_TABS.map(t => (
        <button key={t.key} type="button" onClick={() => onChange?.(t.key)}
          className={`dr-tab ${active === t.key ? 'dr-tab--on' : ''}`}>
          {t.label}
        </button>
      ))}
    </nav>
  );
}

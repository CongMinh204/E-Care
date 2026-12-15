// Data for the staff patient, alert, symptom catalog and device screens.
// Alerts and patients come from the back end (/api/v1/staff/alerts, /api/v1/patients).
// Devices (UC-35) have no API yet: they use SAMPLE DATA kept in memory
// (lost on reload). Replace the bodies of those functions when the API exists, keeping the return types.
import { apiRequest } from '../client'
import { doctorApi, type DoctorPatient, type VitalReading } from '../doctor/doctorApi'

export type PatientRef = { id: string; name: string; code: string };
export type StaffPatient = DoctorPatient;
export type { VitalReading };

// ---------- Alerts ----------
export type Severity = 'CRITICAL' | 'WARNING';
export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
/** One row of the alert overview: a patient who has alerts. */
export type StaffAlertPatient = {
  patient: PatientRef;
  doctor: string | null;
  openCount: number;
  acknowledgedCount: number;
  resolvedCount: number;
  /** Worst severity among the alerts not resolved yet; null when every alert is resolved. */
  highestSeverity: Severity | null;
  latestTitle: string;
  latestAt: string; // clinic local "yyyy-MM-ddTHH:mm:ss"
};
export type StaffContact = { name: string; phone: string | null };
export type StaffFamilyContact = StaffContact & { relationship: string | null; primaryContact: boolean };
export type StaffAlertItem = {
  alertId: number;
  alertType: string;
  title: string;
  message: string | null;
  severity: Severity;
  state: AlertStatus;
  triggeredAt: string;
  occurrenceCount: number | null;
  resolutionNote: string | null;
};
/** Alert detail of one patient with the people to call. */
export type StaffAlertDetail = {
  patient: PatientRef;
  patientPhone: string | null;
  emergencyContact: string | null;
  responsibleDoctor: StaffContact | null;
  familyMembers: StaffFamilyContact[];
  alerts: StaffAlertItem[];
};

// ---------- Devices ----------
export type DeviceStatus = 'CONNECTED' | 'DISCONNECTED' | 'READY';
export type Device = {
  code: string;
  patient: PatientRef | null;
  type: string;
  status: DeviceStatus;
  battery: number; // %
  lastSync: string | null; // ISO
};

interface StaffAlertPatientDto {
  patientId: number
  patientCode: string
  patientName: string | null
  responsibleDoctorName: string | null
  openCount: number
  acknowledgedCount: number
  resolvedCount: number
  highestSeverity: Severity | null
  latestTitle: string
  latestAt: string
}
interface StaffAlertDetailDto {
  patientId: number
  patientCode: string
  patientName: string | null
  patientPhone: string | null
  emergencyContact: string | null
  responsibleDoctor: StaffContact | null
  familyMembers: StaffFamilyContact[]
  alerts: StaffAlertItem[]
}
interface StaffPatientProfileDto {
  patientId: number
  patientCode: string
  fullName: string
  dateOfBirth: string | null
  gender: string | null
  responsibleDoctorName?: string | null
  phone?: string | null
  relativeName?: string | null
  relativePhone?: string | null
  emergencyContact?: string | null
}

// ---------- SAMPLE DATA (no API yet) ----------
const at = (daysAgo: number, h: number, m: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

let devices: Device[] = [
  { code: 'SW-1042', patient: null, type: 'Đồng hồ thông minh', status: 'CONNECTED',
    battery: 76, lastSync: at(3, 9, 12) },
  { code: 'SW-1043', patient: null, type: 'Đồng hồ thông minh', status: 'CONNECTED',
    battery: 54, lastSync: at(3, 9, 10) },
  { code: 'SW-1051', patient: null, type: 'Đồng hồ thông minh', status: 'DISCONNECTED',
    battery: 12, lastSync: at(4, 22, 40) },
  { code: 'SW-1060', patient: null, type: 'Đồng hồ thông minh', status: 'READY',
    battery: 100, lastSync: null },
];

const wait = <T,>(v: T): Promise<T> => new Promise(res => setTimeout(() => res(v), 150));

function ageOf(dateOfBirth: string | null): number | null {
  if (!dateOfBirth) return null
  const dob = new Date(dateOfBirth)
  if (Number.isNaN(dob.getTime())) return null
  const now = new Date()
  let age = now.getFullYear() - dob.getFullYear()
  if (now.getMonth() < dob.getMonth() || (now.getMonth() === dob.getMonth() && now.getDate() < dob.getDate())) {
    age--
  }
  return age
}

function genderOf(gender: string | null): 'Nữ' | 'Nam' {
  const g = (gender ?? '').trim().toLowerCase()
  return g.startsWith('f') || g === 'nữ' || g === 'nu' ? 'Nữ' : 'Nam'
}

function cleanText(v?: string | null): string | null {
  const s = (v ?? '').trim()
  return s.length > 0 ? s : null
}

function toStaffPatient(p: StaffPatientProfileDto): StaffPatient {
  return {
    id: String(p.patientId),
    name: p.fullName,
    code: p.patientCode,
    gender: genderOf(p.gender),
    age: ageOf(p.dateOfBirth),
    doctor: p.responsibleDoctorName ?? '',
    phone: cleanText(p.phone),
    relativeName: cleanText(p.relativeName),
    relativePhone: cleanText(p.relativePhone ?? p.emergencyContact),
    openAlerts: 0,
  }
}

export const staffApi = {
  /** UC-39: one row per patient who has alerts (every patient of the center). */
  async listAlertPatients(): Promise<StaffAlertPatient[]> {
    const rows = await apiRequest<StaffAlertPatientDto[]>('/api/v1/staff/alerts')
    return rows.map((r) => ({
      patient: { id: String(r.patientId), name: r.patientName ?? r.patientCode, code: r.patientCode },
      doctor: r.responsibleDoctorName,
      openCount: r.openCount,
      acknowledgedCount: r.acknowledgedCount,
      resolvedCount: r.resolvedCount,
      highestSeverity: r.highestSeverity,
      latestTitle: r.latestTitle,
      latestAt: r.latestAt,
    }))
  },

  /** UC-39: alerts of one patient with the phone numbers of the patient, the doctor and the family. */
  async getAlertDetail(patientId: string): Promise<StaffAlertDetail> {
    const d = await apiRequest<StaffAlertDetailDto>(`/api/v1/staff/alerts/patients/${encodeURIComponent(patientId)}`)
    return {
      patient: { id: String(d.patientId), name: d.patientName ?? d.patientCode, code: d.patientCode },
      patientPhone: d.patientPhone,
      emergencyContact: cleanText(d.emergencyContact),
      responsibleDoctor: d.responsibleDoctor,
      familyMembers: d.familyMembers,
      alerts: d.alerts,
    }
  },

  /** UC-12: every patient of the center. */
  async listPatients(): Promise<StaffPatient[]> {
    const list = await apiRequest<StaffPatientProfileDto[]>('/api/v1/patients')
    return list.map(toStaffPatient)
  },

  /** Chi tiết hồ sơ một bệnh nhân cho màn hình chi tiết bên staff. */
  async getPatient(id: string): Promise<StaffPatient> {
    const p = await apiRequest<StaffPatientProfileDto>(`/api/v1/patients/${encodeURIComponent(id)}`)
    return toStaffPatient(p)
  },

  /** Chỉ số sinh tồn 24h & lần đo gần nhất cho màn hình chi tiết bệnh nhân bên staff. */
  async listVitals(patientId: string): Promise<VitalReading[]> {
    return doctorApi.listVitals(patientId)
  },

  listDevices: (): Promise<Device[]> => wait(devices.map(d => ({ ...d }))),

  // Adds a device or changes the patient assigned to an existing one.
  async saveDevice(code: string, patientId: string): Promise<Device> {
    const c = code.trim().toUpperCase();
    if (!c) throw new Error('Vui lòng nhập mã thiết bị.');
    const patients = await staffApi.listPatients();
    const patient = patientId ? patients.find(p => p.id === patientId) ?? null : null;
    if (patientId && !patient) throw new Error('Không tìm thấy bệnh nhân.');
    if (patient && devices.some(d => d.code !== c && d.patient?.id === patient.id)) {
      throw new Error('Bệnh nhân này đã được gán thiết bị khác.');
    }
    const cur = devices.find(d => d.code === c);
    if (cur) {
      const next = { ...cur, patient };
      devices = devices.map(d => (d.code === c ? next : d));
      return wait(next);
    }
    const created: Device = { code: c, patient, type: 'Đồng hồ thông minh',
      status: 'READY', battery: 100, lastSync: null };
    devices = [...devices, created];
    return wait(created);
  },
};
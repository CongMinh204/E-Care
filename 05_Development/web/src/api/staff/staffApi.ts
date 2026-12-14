// Data for the staff patient, alert, symptom catalog and device screens.
// Alerts and patients come from the back end (/api/v1/watch/alerts, /api/v1/patients).
// Devices (UC-35) have no API yet: they use SAMPLE DATA kept in memory
// (lost on reload). Replace the bodies of those functions when the API exists, keeping the return types.
import { ApiError, apiRequest } from '../client'
import { doctorApi, type DoctorPatient, type VitalReading } from '../doctor/doctorApi'

export type PatientRef = { id: string; name: string; code: string };
export type StaffPatient = DoctorPatient;
export type { VitalReading };

// ---------- Alerts ----------
export type Severity = 'CRITICAL' | 'WARNING';
export type AlertStatus = 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED';
export type StaffAlert = {
  id: number;
  patient: PatientRef;
  title: string;
  at: string; // ISO
  severity: Severity;
  status: AlertStatus;
  doctor: string;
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

interface WatchDashboardDto {
  patient: { patientId: number; patientCode: string; name: string }
}
interface LiveAlertDto {
  id: number
  title: string
  severity: Severity
  status: AlertStatus
  createdAt: string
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
  /** UC-39: alerts of the watch with the patient and the responsible doctor. */
  async listAlerts(): Promise<StaffAlert[]> {
    let watch: WatchDashboardDto
    try {
      watch = await apiRequest<WatchDashboardDto>('/api/v1/watch/dashboard')
    } catch (err) {
      if (err instanceof ApiError && err.code === 'DEVICE_NOT_ASSIGNED') return []
      throw err
    }
    const [alerts, profile] = await Promise.all([
      apiRequest<LiveAlertDto[]>('/api/v1/watch/alerts'),
      apiRequest<{ responsibleDoctorName: string | null }>(`/api/v1/patients/${watch.patient.patientId}`),
    ])
    const patient = { id: String(watch.patient.patientId), name: watch.patient.name, code: watch.patient.patientCode }
    return alerts.map((a) => ({
      id: a.id, patient, title: a.title, at: a.createdAt, severity: a.severity, status: a.status,
      doctor: profile.responsibleDoctorName ?? '-',
    }))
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
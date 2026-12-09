// Data for the staff alert, symptom catalog and device screens.
// Alerts and patients come from the back end (/api/v1/watch/alerts, /api/v1/patients).
// The symptom catalog (UC-53) and devices (UC-35) have no API yet: they use SAMPLE DATA kept in memory
// (lost on reload). Replace the bodies of those functions when the API exists, keeping the return types.
import { ApiError, apiRequest } from '../client'

export type PatientRef = { id: string; name: string; code: string };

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

// ---------- Symptom catalog ----------
export type SymptomItem = {
  id: string;
  code: string;
  name: string;
  instantAlert: boolean; // alert the doctor at once
  active: boolean;
};
export type SymptomInput = { id?: string; name: string; instantAlert: boolean; active: boolean };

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

// ---------- SAMPLE DATA (no API yet) ----------
const at = (daysAgo: number, h: number, m: number): string => {
  const d = new Date();
  d.setDate(d.getDate() - daysAgo);
  d.setHours(h, m, 0, 0);
  return d.toISOString();
};

let symptoms: SymptomItem[] = [
  { id: 's1', code: 'TC01', name: 'Chóng mặt', instantAlert: false, active: true },
  { id: 's2', code: 'TC02', name: 'Đau ngực', instantAlert: true, active: true },
  { id: 's3', code: 'TC03', name: 'Khó thở', instantAlert: true, active: true },
  { id: 's4', code: 'TC04', name: 'Mệt mỏi', instantAlert: false, active: true },
  { id: 's5', code: 'TC05', name: 'Đau đầu', instantAlert: false, active: true },
  { id: 's6', code: 'TC06', name: 'Buồn nôn', instantAlert: false, active: true },
];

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
  async listPatients(): Promise<PatientRef[]> {
    const list = await apiRequest<{ patientId: number; fullName: string; patientCode: string }[]>('/api/v1/patients')
    return list.map((p) => ({ id: String(p.patientId), name: p.fullName, code: p.patientCode }))
  },

  listSymptoms: (): Promise<SymptomItem[]> => wait(symptoms.map(s => ({ ...s }))),

  async saveSymptom(input: SymptomInput): Promise<SymptomItem> {
    const name = input.name.trim();
    if (!name) throw new Error('Vui lòng nhập tên triệu chứng.');
    const dup = symptoms.some(s => s.id !== input.id && s.name.toLowerCase() === name.toLowerCase());
    if (dup) throw new Error('Triệu chứng này đã có trong danh mục.');

    if (input.id) {
      const cur = symptoms.find(s => s.id === input.id);
      if (!cur) throw new Error('Không tìm thấy triệu chứng.');
      const next = { ...cur, name, instantAlert: input.instantAlert, active: input.active };
      symptoms = symptoms.map(s => (s.id === cur.id ? next : s));
      return wait(next);
    }
    const n = symptoms.length + 1;
    const created: SymptomItem = {
      id: 's' + Date.now(),
      code: 'TC' + String(n).padStart(2, '0'),
      name,
      instantAlert: input.instantAlert,
      active: true,
    };
    symptoms = [...symptoms, created];
    return wait(created);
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

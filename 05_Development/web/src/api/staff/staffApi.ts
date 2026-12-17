// Data for the staff patient, alert, symptom catalog and device screens.
// Alerts and patients come from the back end (/api/v1/staff/alerts, /api/v1/patients).
// Devices (UC-35) come from /api/v1/staff/devices.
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
/** ACTIVE: assigned to a patient; FREE: not assigned (Device.status Active / Inactive). */
export type DeviceStatus = 'ACTIVE' | 'FREE';
export type Device = {
  id: number;
  code: string;
  patient: PatientRef | null;
  status: DeviceStatus;
  assignedAt: string | null; // ISO, time of the last assignment change
  lastReadingAt: string | null; // ISO, latest saved reading of the watch
};

interface DeviceDto {
  deviceId: number
  deviceUid: string
  status: string
  patientId: number | null
  patientCode: string | null
  patientName: string | null
  assignedAt: string | null
  lastReadingAt: string | null
}

function toDevice(d: DeviceDto): Device {
  return {
    id: d.deviceId,
    code: d.deviceUid,
    patient: d.patientId === null ? null
      : { id: String(d.patientId), name: d.patientName ?? '', code: d.patientCode ?? '' },
    status: d.status === 'Active' ? 'ACTIVE' : 'FREE',
    assignedAt: d.assignedAt,
    lastReadingAt: d.lastReadingAt,
  }
}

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

  async listDevices(): Promise<Device[]> {
    const rows = await apiRequest<DeviceDto[]>('/api/v1/staff/devices')
    return rows.map(toDevice)
  },

  /** Registers a new watch, assigned at once when a patient is chosen. */
  async createDevice(code: string, patientId: string): Promise<Device> {
    const d = await apiRequest<DeviceDto>('/api/v1/staff/devices', {
      method: 'POST',
      body: { deviceUid: code.trim(), patientId: patientId ? Number(patientId) : null },
    })
    return toDevice(d)
  },

  /** Assigns the watch to the patient, or takes it back when patientId is empty. */
  async assignDevice(deviceId: number, patientId: string): Promise<Device> {
    const d = await apiRequest<DeviceDto>(`/api/v1/staff/devices/${deviceId}/patient`, {
      method: 'PUT',
      body: { patientId: patientId ? Number(patientId) : null },
    })
    return toDevice(d)
  },
};
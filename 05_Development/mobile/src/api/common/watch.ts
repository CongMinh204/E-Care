/** Live data of the watch (UC-37 vitals, UC-39/40 alerts). Called by Elderly and Family Member. */
import { apiRequest } from '../client'

export type Status = 'NORMAL' | 'WARNING' | 'CRITICAL' | 'NONE'
export type Metric = { value: number; status: Status; spark: number[] }

export type LiveAlert = {
  id: number
  type: string
  title: string
  severity: 'CRITICAL' | 'WARNING'
  message: string
  status: 'OPEN' | 'ACKNOWLEDGED' | 'RESOLVED'
  createdAt: string
  note: string | null
}

export type MinuteSample = {
  t: number
  bpm: number
  spo2: number
}

export type LastMinuteHeartRate = {
  max: number | null
  min: number | null
  samples: MinuteSample[]
}

export type Dashboard = {
  patient: {
    patientId: number
    patientCode: string
    name: string
    initials: string
    age: number | null
    phone: string | null
  }
  doctorName?: string | null
  doctorPhone?: string | null
  online: boolean
  fingerOn: boolean
  updatedAt: number | null
  heartRate: Metric
  spo2: Metric
  fall: boolean
  sos: boolean
  accel: { g: number; max: number }
  help: boolean
  openAlert: LiveAlert | null
  openAlertCount: number
  lastMinuteHr?: LastMinuteHeartRate
}

export type Point = { t: number; v: number }

export function fetchDashboard(): Promise<Dashboard> {
  return apiRequest<Dashboard>('/api/v1/watch/dashboard')
}

/** metric hr or spo2: one point every 30 s over the last 24 hours. */
export function fetchVitalHistory(metric: 'hr' | 'spo2'): Promise<{ points: Point[] }> {
  return apiRequest<{ points: Point[] }>(`/api/v1/watch/vitals/history?metric=${metric}`)
}

export function fetchAlerts(): Promise<LiveAlert[]> {
  return apiRequest<LiveAlert[]>('/api/v1/watch/alerts')
}

/** UC-40: family member (or doctor) acknowledges an alert. */
export function acknowledgeAlert(alertId: number): Promise<void> {
  return apiRequest<void>(`/api/v1/watch/alerts/${alertId}/acknowledge`, { method: 'POST' })
}
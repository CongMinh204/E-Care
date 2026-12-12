import { apiRequest } from '../client'

export interface NurseOrderItem {
  id: number
  patientId: number
  patientName: string
  patientCode: string
  patientAddress: string | null
  doctorId: number
  doctorName: string
  assignedNurseId: number | null
  assignedNurseName: string | null
  orderTitle: string
  orderType: string
  instructions: string | null
  scheduledStart: string
  scheduledEnd: string
  requiresVitals: boolean
  requiresMedAdmin: boolean
  status: 'Open' | 'Completed'
  checkInTime: string | null
  checkOutTime: string | null
  resultNotes: string | null
  medicationAdminRecord: string | null
}

export interface OrderVitalItem {
  id: number
  heartRate: number | null
  spo2: number | null
  systolicBp: number | null
  diastolicBp: number | null
  temperature: number | null
  measuredAt: string
}

export interface OrderDoseItem {
  doseId: number
  medicineName: string
  dosage: string
  unit: string
  scheduledAt: string
  status: 'Pending' | 'Taken' | 'Missed' | string
  confirmedAt: string | null
}

export interface NurseOrderDetail extends NurseOrderItem {
  patientAge: number | null
  vitals: OrderVitalItem[]
  doses: OrderDoseItem[]
}

export interface RecordVitalsBody {
  heartRate?: number
  spo2?: number
  systolicBp?: number
  diastolicBp?: number
  temperature?: number
}

export function fetchNurseCareOrders(status: 'Open' | 'Completed'): Promise<NurseOrderItem[]> {
  return apiRequest<NurseOrderItem[]>(`/api/v1/nurse/care-orders?status=${status}`)
}

export function fetchNurseCareOrderDetail(id: number): Promise<NurseOrderDetail> {
  return apiRequest<NurseOrderDetail>(`/api/v1/nurse/care-orders/${id}`)
}

export function checkInNurseCareOrder(id: number): Promise<NurseOrderDetail> {
  return apiRequest<NurseOrderDetail>(`/api/v1/nurse/care-orders/${id}/check-in`, {
    method: 'POST',
  })
}

export function recordNurseOrderVitals(
  id: number,
  body: RecordVitalsBody,
): Promise<NurseOrderDetail> {
  return apiRequest<NurseOrderDetail>(`/api/v1/nurse/care-orders/${id}/vitals`, {
    method: 'POST',
    body,
  })
}

export function confirmNurseOrderDose(id: number, doseId: number): Promise<NurseOrderDetail> {
  return apiRequest<NurseOrderDetail>(`/api/v1/nurse/care-orders/${id}/doses/${doseId}/confirm`, {
    method: 'POST',
  })
}

export function saveNurseOrderResult(id: number, resultNotes: string): Promise<NurseOrderDetail> {
  return apiRequest<NurseOrderDetail>(`/api/v1/nurse/care-orders/${id}/result`, {
    method: 'PUT',
    body: { resultNotes },
  })
}

export function checkOutNurseCareOrder(id: number): Promise<NurseOrderDetail> {
  return apiRequest<NurseOrderDetail>(`/api/v1/nurse/care-orders/${id}/check-out`, {
    method: 'POST',
  })
}

import { apiRequest } from '../client'

export interface DoctorPatientOption {
  patientId: number
  patientCode: string
  fullName: string
}

export interface NursingCareOrderItem {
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
  status: string
  confirmedAt: string | null
}

export interface NursingCareOrderDetail extends NursingCareOrderItem {
  patientAge: number | null
  vitals: OrderVitalItem[]
  doses: OrderDoseItem[]
}

export interface CreateCareOrderPayload {
  patientId: number
  orderTitle: string
  orderType: string
  instructions: string
  scheduledStart: string
  scheduledEnd: string
  requiresVitals: boolean
  requiresMedAdmin: boolean
}

export interface NextAvailablePayload {
  nextAvailableInMinutes: number | null
  nextAvailableAt: string | null
}

export function listDoctorCareOrderPatients(): Promise<DoctorPatientOption[]> {
  return apiRequest<DoctorPatientOption[]>('/api/v1/doctor/care-orders/patients')
}

export function listDoctorCareOrders(): Promise<NursingCareOrderItem[]> {
  return apiRequest<NursingCareOrderItem[]>('/api/v1/doctor/care-orders')
}

export function getDoctorCareOrderDetail(id: number): Promise<NursingCareOrderDetail> {
  return apiRequest<NursingCareOrderDetail>(`/api/v1/doctor/care-orders/${id}`)
}

export function createDoctorCareOrder(
  payload: CreateCareOrderPayload,
): Promise<NursingCareOrderItem> {
  return apiRequest<NursingCareOrderItem>('/api/v1/doctor/care-orders', {
    method: 'POST',
    body: payload,
  })
}

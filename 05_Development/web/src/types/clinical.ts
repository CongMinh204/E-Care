// TypeScript types matching M4 backend DTOs (/api/v1/...).

export interface PatientSummary {
  patientId: number
  patientCode: string
  fullName: string | null
  phone: string | null
  dateOfBirth: string
  gender: string
  responsibleDoctorId: number | null
  status: string
}

export interface PatientProfile {
  patientId: number
  userId: number
  patientCode: string
  fullName: string | null
  phone: string | null
  email: string | null
  dateOfBirth: string
  gender: string
  address: string | null
  emergencyContact: string | null
  healthBackground: string | null
  responsibleDoctorId: number | null
  responsibleDoctorName: string | null
  status: string
  linkedFamilyCount?: number
}

export interface ChronicCondition {
  conditionId: number
  medicalRecordId: number
  conditionName: string
  diagnosedDate: string | null
  severity: string | null
  notes: string | null
  status: 'Active' | 'Resolved' | string
  createdBy: number | null
}

export interface AppointmentSummary {
  appointmentId: number
  doctorId: number
  doctorName: string | null
  scheduledStart: string
  scheduledEnd: string
  status: string
  findings: string | null
  conclusion: string | null
  suggestedReexamDate: string | null
  checkInTime?: string | null
}

export interface LatestCompletedVisit {
  appointmentId: number
  doctorId: number
  doctorName: string
  specialty: string
  scheduledStart: string
  checkInTime?: string | null
  reason?: string | null
  symptoms?: string | null
  findings?: string | null
  diagnosis?: string | null
  conclusion?: string | null
  advice?: string | null
  suggestedReexamDate?: string | null
}

export interface MedicalRecord {
  medicalRecordId: number
  patientId: number
  bloodType: string | null
  allergies: string | null
  pastDiagnoses: string | null
  heightCm: number | null
  weightKg: number | null
  updatedBy: number | null
  chronicConditions: ChronicCondition[]
  appointments: AppointmentSummary[]
  latestCompletedVisit?: LatestCompletedVisit | null
}

export interface LatestVitals {
  patientId: number
  heartRate?: number | null
  spo2?: number | null
  measuredAt: string
}

export interface UpdateMedicalRecordRequest {
  bloodType?: string | null
  allergies?: string | null
  pastDiagnoses?: string | null
  heightCm?: number | null
  weightKg?: number | null
}

export interface CreateChronicConditionRequest {
  conditionName: string
  diagnosedDate?: string | null
  severity?: string | null
  notes?: string | null
}

export interface UpdateChronicConditionRequest {
  conditionName: string
  diagnosedDate?: string | null
  severity?: string | null
  notes?: string | null
  status: 'Active' | 'Resolved'
}

export interface CarePlan {
  carePlanId: number
  patientId: number
  doctorId: number
  doctorName: string | null
  treatmentGoals: string | null
  dietExerciseNotes: string | null
  startDate: string
  endDate: string | null
  status: 'Active' | 'Closed' | string
}

export interface CreateCarePlanRequest {
  treatmentGoals: string
  dietExerciseNotes?: string | null
  startDate: string
  endDate?: string | null
}

export interface UpdateCarePlanRequest {
  treatmentGoals: string
  dietExerciseNotes?: string | null
  startDate: string
  endDate?: string | null
  status: 'Active' | 'Closed'
}

export interface PrescriptionItemRequest {
  itemId?: number
  medicineId: number
  medicineName: string
  dosage: string
  unit: string
  frequencyPerDay: number
  scheduleTimes: string
  durationDays: number
  instructions?: string | null
}

export interface CreatePrescriptionRequest {
  patientId: number
  appointmentId: number
  diagnosis?: string | null
  startDate: string
  endDate?: string | null
  notes?: string | null
  items: PrescriptionItemRequest[]
}

export interface UpdatePrescriptionRequest {
  diagnosis?: string | null
  startDate: string
  endDate?: string | null
  notes?: string | null
  items: PrescriptionItemRequest[]
}

export interface PrescriptionItem {
  itemId: number
  medicineId?: number | null
  current?: boolean
  medicineName: string
  dosage: string
  unit: string
  frequencyPerDay: number
  scheduleTimes: string
  durationDays: number
  instructions: string | null
}

export interface Prescription {
  prescriptionId: number
  patientId: number
  doctorId: number
  doctorName: string | null
  appointmentId: number
  diagnosis: string | null
  startDate: string
  startDateEditable?: boolean
  endDate: string | null
  notes: string | null
  status: 'Active' | 'Completed' | 'Cancelled' | string
  items: PrescriptionItem[]
}

export interface MedicationDose {
  doseId: number
  prescriptionId: number | null
  prescriptionItemId: number | null
  patientId: number
  medicineName: string | null
  dosage: string | null
  unit: string | null
  instructions: string | null
  scheduledAt: string
  status: 'Pending' | 'Taken' | 'Missed' | string
  confirmedAt: string | null
  confirmedBy: number | null
}

export interface MedicationAdherence {
  patientId: number
  from: string
  to: string
  totalDoses: number
  takenDoses: number
  missedDoses: number
  pendingDoses: number
  adherenceRate: number
}

export interface MedicineOption {
  medicineId: number
  innName: string
  brandName: string | null
  viName: string | null
  strength: string
  defaultUnit: string
  route: string
  displayName: string
}

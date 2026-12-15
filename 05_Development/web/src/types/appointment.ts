// Medical appointments as the doctor and the center staff see them.

export type AppointmentStatus = 'Booked' | 'Completed' | 'Cancelled' | 'NoShow'
/** Steps of a visit, used by the check-in tabs (sent as `stage`). */
export type VisitStage = 'NOT_ARRIVED' | 'WAITING' | 'IN_EXAM' | 'COMPLETED' | 'NO_SHOW'
export type AppointmentRange = 'TODAY' | 'WEEK' | 'ALL'

/** One row of DR_LichKham and ST_CheckIn. Times are local "yyyy-MM-ddTHH:mm:ss". */
export interface AppointmentRow {
  appointmentId: number
  start: string
  end: string
  status: AppointmentStatus
  /** Set by UC-65 Check In Patient; "checked in" is not a status. */
  checkInTime: string | null
  patientId: number
  patientCode: string
  patientName: string
  patientPhone: string
  doctorId: number
  doctorName: string
  /** Reason for the visit written by the patient when booking; optional. */
  reason: string | null
  /** Number in the doctor's queue of the day, given at check-in. */
  queueNumber: number | null
  /** When the doctor called the patient in; null while waiting. */
  examStartedAt: string | null
  /** The patient's responsible doctor (BR-01); null until Staff assign one. */
  responsibleDoctorId: number | null
  responsibleDoctorName: string | null
}

/** Paging fields of a list searched on the back end. `page` counts from 0. */
export interface PageInfo {
  page: number
  size: number
  totalItems: number
  totalPages: number
}

/** Search text and page sent to a list API. `page` counts from 0. */
export interface ListQuery {
  q: string
  page: number
  size: number
}

export interface DoctorAppointmentList extends PageInfo {
  today: string
  todayTotal: number
  todayCheckedIn: number
  todayCompleted: number
  /** Today's queue: the patient in exam first, then the waiting ones by queue number. */
  queue: AppointmentRow[]
  items: AppointmentRow[]
}

export interface CheckInList extends PageInfo {
  date: string
  total: number
  notArrived: number
  waiting: number
  inExam: number
  completed: number
  noShow: number
  items: AppointmentRow[]
}

export interface DoctorAppointmentDetail {
  appointmentId: number
  start: string
  end: string
  status: AppointmentStatus
  checkInTime: string | null
  queueNumber: number | null
  examStartedAt: string | null
  /** Reason for the visit written by the patient when booking; optional. */
  reason: string | null
  symptoms: string | null
  vitals: ExamVitals | null
  findings: string | null
  diagnosis: string | null
  conclusion: string | null
  advice: string | null
  frequencyNote: string | null
  suggestedReexamDate: string | null
  patientId: number
  patientCode: string
  patientName: string
  gender: string
  dateOfBirth: string
  patientPhone: string
  doctorName: string
  /** Medicines prescribed in this visit (created when it was completed). */
  medicines: PrescribedMedicine[]
  /** False for another doctor's visit: shown read-only, its note only once completed. */
  ownVisit: boolean
}

/** One medicine of a prescription (UC-18). `scheduleTimes` is "08:00,20:00". */
export interface PrescribedMedicine {
  itemId: number | null
  /** Catalog medicine; null for medicines prescribed before the catalog existed. */
  medicineId: number | null
  medicineName: string
  dosage: string
  unit: string
  frequencyPerDay: number
  scheduleTimes: string
  durationDays: number
  instructions: string | null
}

/** Allergies and current medicines shown next to the prescription in the exam note. */
export interface PrescribingContext {
  allergies: string | null
  currentMedicines: PrescribedMedicine[]
  /** Only the responsible doctor's prescription replaces the current one; others cannot change it. */
  responsibleDoctor: boolean
}

/** A medicine sent with the completed exam note. */
export interface MedicineInput {
  medicineId: number
  medicineName: string
  dosage: string
  unit: string
  frequencyPerDay: number
  scheduleTimes: string
  durationDays: number
  instructions: string
}

/** Vital signs the doctor measures during a visit; every value is optional. */
export interface ExamVitals {
  heartRate: number | null
  systolicBp: number | null
  diastolicBp: number | null
  temperature: number | null
  spo2: number | null
}

/** Exam note sent by the doctor; `complete` false saves a draft. */
export interface ExamInput {
  symptoms: string
  vitals: ExamVitals
  findings: string
  diagnosis: string
  conclusion: string
  advice: string
  suggestedReexamDate: string | null
  /** Whether a re-examination is needed; must be chosen (true or false) to complete the visit. */
  reexamNeeded: boolean | null
  complete: boolean
  /** The prescription of the visit; created only when `complete` is true. */
  medicines: MedicineInput[]
}

/** The parts of the medical record (UC-14) shown beside the exam note. */
export interface MedicalRecordSummary {
  /** Null when no record is saved yet. */
  medicalRecordId: number | null
  bloodType: string | null
  allergies: string | null
  pastDiagnoses: string | null
  heightCm: number | null
  weightKg: number | null
  chronicConditions: { conditionId: number; conditionName: string; severity: string | null; status: string }[]
  appointments: {
    appointmentId: number
    doctorName: string
    scheduledStart: string
    status: AppointmentStatus
    findings: string | null
    conclusion: string | null
  }[]
}

export interface CaregiverTaskTypeOption {
  id: number
  taskName: string
}

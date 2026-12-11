import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fetchPatientProfile } from '../api/common/patients'
import { ComingSoon } from '../components/ComingSoon'
import type { PatientProfile } from '../types/clinical'
import CarePlanTab from './CarePlanTab'
import { Avatar, PatientTabs } from './DoctorUi'
import type { PatientTabKey } from './doctorFormat'
import MedicalRecordTab from './MedicalRecordTab'
import PatientOverviewTab from './PatientOverviewTab'
import PrescriptionTab from './PrescriptionTab'
import VitalsChartPage from './VitalsChartPage'
import '../css/doctor.css'

function formatGender(gender: string) {
  if (gender === 'Male') return 'Nam'
  if (gender === 'Female') return 'Nữ'
  return gender || '-'
}

function calcAge(dob: string) {
  const year = Number(dob.slice(0, 4))
  if (!year) return null
  return new Date().getFullYear() - year
}

export default function PatientDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [tab, setTab] = useState<PatientTabKey>('overview')
  const [profile, setProfile] = useState<PatientProfile | null>(null)

  useEffect(() => {
    fetchPatientProfile(id)
      .then((data) => setProfile(data))
      .catch(() => setProfile(null))
  }, [id])

  if (tab === 'vitals') {
    return (
      <VitalsChartPage
        patientId={id}
        onTabChange={setTab}
        onHandleAlert={() => navigate('/doctor/alerts')}
      />
    )
  }

  const age = profile ? calcAge(profile.dateOfBirth) : null
  const prefix = profile?.gender === 'Female' ? 'Bà' : 'Ông'

  return (
    <div className="dr-page">
      {profile && (
        <div className="dr-card dr-phead">
          <Avatar name={profile.fullName ?? profile.patientCode} size={52} />
          <div className="dr-phead__info">
            <h2>{prefix} {profile.fullName ?? profile.patientCode}</h2>
            <p>
              {profile.patientCode} · {formatGender(profile.gender)}
              {age !== null ? ` · ${age} tuổi` : ''} · Bác sĩ phụ trách: {profile.responsibleDoctorName ?? '-'}
            </p>
          </div>
          <button type="button" className="dr-btn dr-btn--soft" onClick={() => navigate('/doctor/patients')}>
            ← Danh sách
          </button>
        </div>
      )}

      <PatientTabs active={tab} onChange={setTab} />

      {tab === 'overview' && <PatientOverviewTab patientId={id} onTabChange={setTab} />}
      {tab === 'record' && <MedicalRecordTab patientId={id} />}
      {tab === 'plan' && <CarePlanTab patientId={id} />}
      {tab === 'rx' && <PrescriptionTab patientId={id} />}
      {tab !== 'overview' && tab !== 'record' && tab !== 'plan' && tab !== 'rx' && <ComingSoon />}
    </div>
  )
}

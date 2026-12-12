import { useEffect, useState } from 'react'
import { useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { fetchPatientProfile } from '../api/common/patients'
import { ComingSoon } from '../components/ComingSoon'
import type { PatientProfile } from '../types/clinical'
import CarePlanTab from './CarePlanTab'
import { Avatar, PatientTabs } from './DoctorUi'
import { PATIENT_TABS, type PatientTabKey } from './doctorFormat'
import ExamResultsTab from './ExamResultsTab'
import AppointmentHistoryTab from './AppointmentHistoryTab'
import MedicalRecordTab from './MedicalRecordTab'
import PatientOverviewTab from './PatientOverviewTab'
import PrescriptionTab from './PrescriptionTab'
import VitalsChartPage from './VitalsChartPage'
import '../css/doctor.css'

export default function PatientDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  // The open tab is kept in the address (?tab=exam), so "back" from a visit returns to the same tab.
  const [searchParams, setSearchParams] = useSearchParams()
  const asked = searchParams.get('tab')
  const tab: PatientTabKey = PATIENT_TABS.some((x) => x.key === asked) ? (asked as PatientTabKey) : 'overview'
  const setTab = (next: PatientTabKey) =>
    setSearchParams(next === 'overview' ? {} : { tab: next }, { replace: true })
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

  const prefix = profile?.gender === 'Female' ? 'Bà' : 'Ông'

  return (
    <div className="dr-page">
      {profile && (
        <div className="dr-card dr-phead">
          <Avatar name={profile.fullName ?? profile.patientCode} size={52} />
          <div className="dr-phead__info">
            <h2>{prefix} {profile.fullName ?? profile.patientCode}</h2>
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
      {tab === 'history' && <AppointmentHistoryTab key={id} patientId={id} />}
      {tab === 'exam' && <ExamResultsTab patientId={id} />}
      {tab !== 'overview' && tab !== 'record' && tab !== 'plan' && tab !== 'rx' && tab !== 'history' && tab !== 'exam' && <ComingSoon />}
    </div>
  )
}

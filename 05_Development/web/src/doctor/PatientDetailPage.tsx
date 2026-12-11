import { useEffect, useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { fetchPatientProfile } from '../api/common/patients'
import { ComingSoon } from '../components/ComingSoon'
import { errorMessage, useI18n } from '../i18n/context'
import type { PatientProfile } from '../types/clinical'
import CarePlanTab from './CarePlanTab'
import { Avatar, PatientTabs } from './DoctorUi'
import type { PatientTabKey } from './doctorFormat'
import ExamResultsTab from './ExamResultsTab'
import AppointmentHistoryTab from './AppointmentHistoryTab'
import MedicalRecordTab from './MedicalRecordTab'
import PatientOverviewTab from './PatientOverviewTab'
import PrescriptionTab from './PrescriptionTab'
import VitalsChartPage from './VitalsChartPage'
import '../css/doctor.css'

export default function PatientDetailPage() {
  const { t } = useI18n()
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [tab, setTab] = useState<PatientTabKey>('overview')
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [loadedProfileId, setLoadedProfileId] = useState('')
  const [profileError, setProfileError] = useState('')
  const [profileRetry, setProfileRetry] = useState(0)
  const profileLoading = loadedProfileId !== id

  useEffect(() => {
    let active = true
    fetchPatientProfile(id)
      .then((data) => {
        if (!active) return
        setProfile(data)
        setProfileError('')
      })
      .catch((err) => {
        if (!active) return
        setProfile(null)
        setProfileError(errorMessage(t, err))
      })
      .finally(() => { if (active) setLoadedProfileId(id) })
    return () => { active = false }
  }, [id, profileRetry, t])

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
  const currentProfile = String(profile?.patientId) === id ? profile : null

  return (
    <div className="dr-page">
      {currentProfile && (
        <div className="dr-card dr-phead">
          <Avatar name={currentProfile.fullName ?? currentProfile.patientCode} size={52} />
          <div className="dr-phead__info">
            <h2>{prefix} {currentProfile.fullName ?? currentProfile.patientCode}</h2>
          </div>
          <button type="button" className="dr-btn dr-btn--soft" onClick={() => navigate('/doctor/patients')}>
            ← Danh sách
          </button>
        </div>
      )}

      <PatientTabs active={tab} onChange={setTab} />

      {tab === 'overview' && <PatientOverviewTab patientId={id} onTabChange={setTab} />}
      {tab === 'record' && (
        <MedicalRecordTab key={id} patientId={id} profile={currentProfile}
          profileLoading={profileLoading} profileError={profileError}
          onRetryProfile={() => {
            setLoadedProfileId('')
            setProfileRetry((retry) => retry + 1)
          }} />
      )}
      {tab === 'plan' && <CarePlanTab patientId={id} />}
      {tab === 'rx' && <PrescriptionTab patientId={id} />}
      {tab === 'history' && <AppointmentHistoryTab key={id} patientId={id} />}
      {tab === 'exam' && <ExamResultsTab patientId={id} />}
      {tab !== 'overview' && tab !== 'record' && tab !== 'plan' && tab !== 'rx' && tab !== 'history' && tab !== 'exam' && <ComingSoon />}
    </div>
  )
}

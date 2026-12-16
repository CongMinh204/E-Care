import { useEffect, useState } from 'react'
import { useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import { fetchPatientProfile } from '../api/common/patients'
import { errorMessage } from '../i18n/errors'
import type { PatientProfile } from '../types/clinical'
import { Avatar, PatientTabs } from './DoctorUi'
import { PATIENT_TABS, type PatientTabKey } from './doctorFormat'
import ExamResultsTab from './ExamResultsTab'
import ChronicConditionsTab from './ChronicConditionsTab'
import MedicalRecordTab from './MedicalRecordTab'
import PatientOverviewTab from './PatientOverviewTab'
import { patientAge } from './patientOverview'
import { patientGender } from './patientList'
import PrescriptionTab from './PrescriptionTab'
import VitalsChartPage from './VitalsChartPage'
import '../css/doctor.css'

export default function PatientDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const { state } = useLocation()
  // The open tab is kept in the address (?tab=exam), so "back" from a visit returns to the same tab.
  const [searchParams, setSearchParams] = useSearchParams()
  const asked = searchParams.get('tab')
  const tab: PatientTabKey = PATIENT_TABS.some((x) => x.key === asked) ? (asked as PatientTabKey) : state?.tab === 'record' ? 'record' : 'overview'
  const setTab = (next: PatientTabKey) =>
    setSearchParams({ tab: next }, { replace: true, state })
  const [profile, setProfile] = useState<PatientProfile | null>(null)
  const [loadedProfileId, setLoadedProfileId] = useState('')
  const [profileError, setProfileError] = useState('')
  const [profileRetry, setProfileRetry] = useState(0)
  const [identityNow, setIdentityNow] = useState(() => new Date())
  const profileLoading = loadedProfileId !== id

  useEffect(() => {
    let active = true
    fetchPatientProfile(id)
      .then((data) => {
        if (!active) return
        setProfile(data)
        setIdentityNow(new Date())
        setProfileError('')
      })
      .catch((err) => {
        if (!active) return
        setProfile(null)
        setProfileError(errorMessage(err))
      })
      .finally(() => { if (active) setLoadedProfileId(id) })
    return () => { active = false }
  }, [id, profileRetry])

  if (tab === 'vitals') {
    return (
      <VitalsChartPage
        patientId={id}
        onTabChange={setTab}
        onHandleAlert={() => navigate('/doctor/alerts')}
      />
    )
  }

  const currentProfile = String(profile?.patientId) === id ? profile : null
  const prefix = currentProfile?.gender === 'Female' ? 'Bà ' : currentProfile?.gender === 'Male' ? 'Ông ' : ''
  const age = patientAge(currentProfile?.dateOfBirth, identityNow)

  return (
    <div className="dr-page">
      {currentProfile && (
        <div className="dr-card dr-phead">
          <Avatar name={currentProfile.fullName ?? currentProfile.patientCode} size={52} />
          <div className="dr-phead__info">
            <h2>{prefix}{currentProfile.fullName ?? currentProfile.patientCode}</h2>
            <p>{currentProfile.patientCode} · {patientGender(currentProfile.gender)}{age !== null && ` · ${age} tuổi`}</p>
          </div>
          <button type="button" className="dr-btn dr-btn--soft" onClick={() => navigate({ pathname: '/doctor/patients', search: state?.from }, { state: state?.listState })}>
            ← Danh sách
          </button>
        </div>
      )}

      <PatientTabs active={tab} onChange={setTab} />

      {tab === 'overview' && <PatientOverviewTab key={id} patientId={id} onTabChange={setTab} />}
      {tab === 'record' && (
        <MedicalRecordTab key={id} patientId={id} profile={currentProfile}
          profileLoading={profileLoading} profileError={profileError}
          onRetryProfile={() => {
            setLoadedProfileId('')
            setProfileRetry((retry) => retry + 1)
          }} />
      )}
      {tab === 'conditions' && (
        <ChronicConditionsTab key={id} patientId={id} profile={currentProfile}
          profileLoading={profileLoading} profileError={profileError}
          onRetryProfile={() => {
            setLoadedProfileId('')
            setProfileRetry((retry) => retry + 1)
          }} />
      )}
      {tab === 'rx' && <>
        {profileError && <div className="dr-card dr-section" role="alert">
          <p>Không tải được thông tin bệnh nhân. {profileError}</p>
          <button className="dr-btn dr-btn--soft" onClick={() => {
            setLoadedProfileId(''); setProfileError(''); setProfileRetry(retry => retry + 1)
          }}>Thử lại thông tin bệnh nhân</button>
        </div>}
        <PrescriptionTab patientId={id} profile={currentProfile} />
      </>}
      {tab === 'exam' && <ExamResultsTab patientId={id} />}
    </div>
  )
}

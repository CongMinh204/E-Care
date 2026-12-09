import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { ComingSoon } from '../components/ComingSoon'
import { PatientTabs } from './DoctorUi'
import type { PatientTabKey } from './doctorFormat'
import VitalsChartPage from './VitalsChartPage'
import '../css/doctor.css'

export default function PatientDetailPage() {
  const { id = '' } = useParams()
  const navigate = useNavigate()
  const [tab, setTab] = useState<PatientTabKey>('vitals')

  if (tab === 'vitals') {
    return (
      <VitalsChartPage
        patientId={id}
        onTabChange={setTab}
        onHandleAlert={() => navigate('/doctor/alerts')}
      />
    )
  }
  // The other tabs are not built yet
  return (
    <div className="dr-page">
      <PatientTabs active={tab} onChange={setTab} />
      <ComingSoon />
    </div>
  )
}
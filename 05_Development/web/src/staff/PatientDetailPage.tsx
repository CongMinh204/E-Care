import { useState } from 'react'
import { useParams } from 'react-router-dom'
import { ComingSoon } from '../components/ComingSoon'
import type { PatientTabKey } from '../doctor/doctorFormat'
import StaffVitalsPage from './StaffVitalsPage'
import { PatientTabs } from './StaffUi'

export default function PatientDetailPage() {
  const { id = '' } = useParams()
  const [tab, setTab] = useState<PatientTabKey>('vitals')

  if (tab === 'vitals') {
    return <StaffVitalsPage patientId={id} activeTab={tab} onTabChange={setTab} />
  }

  return (
    <div className="st-page">
      <PatientTabs active={tab} onChange={setTab} />
      <ComingSoon />
    </div>
  )
}
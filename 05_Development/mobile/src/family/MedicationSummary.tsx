import { useIsFocused } from '@react-navigation/native'
import { useEffect, useState } from 'react'
import { AppState, Pressable, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '../api/client'
import { fetchMedicationDoses, fetchPrescriptions, type MedicationDose } from '../api/common/medication'
import { Card } from '../components/Card'
import { datePart } from '../components/dates'
import { colors } from '../components/theme'
import type { BookablePatient } from '../types/appointment'
import { partitionMedicationSchedule } from '../elderly/medicationSchedule'

function clinicDay() {
  return datePart(new Date(Date.now() + 7 * 3600000).toISOString())
}

export function MedicationSummary({ patient, onOpen }: { patient: BookablePatient, onOpen: () => void }) {
  const focused = useIsFocused()
  const [today, setToday] = useState(clinicDay)
  const [loaded, setLoaded] = useState<{ patientId: number, day: string, doses: MedicationDose[] } | null>(null)
  const [loadError, setLoadError] = useState<{ patientId: number, day: string } | null>(null)
  const patientId = patient.patientId
  const doses = loaded && loaded.patientId === patientId && loaded.day === today ? loaded.doses : null
  const error = loadError?.patientId === patientId && loadError.day === today

  useEffect(() => {
    if (!focused) return
    let active = true
    let pending = false
    async function load() {
      if (!active || pending) return
      pending = true
      const day = clinicDay()
      setToday(day)
      try {
        const [rows, prescriptions] = await Promise.all([
          fetchMedicationDoses(patientId, day + 'T00:00:00', day + 'T23:59:59'),
          fetchPrescriptions(patientId),
        ])
        if (!active) return
        const schedule = partitionMedicationSchedule(rows, prescriptions, day, '').today
        setLoaded({ patientId, day, doses: schedule })
        setLoadError(null)
      } catch (error) {
        if (!active) return
        if (error instanceof ApiError && error.status === 403) setLoaded(null)
        setLoadError({ patientId, day })
      } finally {
        pending = false
      }
    }
    void load()
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') void load()
    }, 30000)
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') void load()
    })
    return () => {
      active = false
      clearInterval(timer)
      subscription.remove()
    }
  }, [focused, patientId])

  const taken = doses?.filter(dose => dose.status === 'Taken').length ?? 0
  const pending = doses?.filter(dose => dose.status === 'Pending').length ?? 0
  const missed = doses?.filter(dose => dose.status === 'Missed').length ?? 0

  return (
    <Pressable accessibilityRole="button" onPress={onOpen}>
      <Card style={styles.card}>
        <View style={styles.row}>
          <Text style={styles.title}>Tuân thủ thuốc hôm nay</Text>
          {pending > 0 && <Text style={styles.pending}>● Còn {pending} liều</Text>}
        </View>
        <Text style={styles.patient}>{patient.fullName}</Text>
        {error && <Text accessibilityLiveRegion="polite" style={styles.detail}>
          {doses ? 'Chưa cập nhật được lịch mới. Bấm để xem đơn thuốc.' : 'Chưa tải được lịch uống thuốc. Bấm để xem đơn thuốc.'}
        </Text>}
        {!doses ? !error && <Text style={styles.detail}>Đang tải lịch uống thuốc…</Text>
          : doses.length === 0 ? <Text style={styles.detail}>Hôm nay không có lịch uống thuốc.</Text>
          : (
            <>
              <View style={styles.track}>
                <View style={{ height: 8, backgroundColor: colors.success, width: `${taken / doses.length * 100}%` }} />
              </View>
              <View style={styles.row}>
                <Text style={styles.detail}>{taken}/{doses.length} liều đã uống</Text>
                {missed > 0 && <Text style={styles.missed}>Quên uống {missed} liều</Text>}
              </View>
            </>
          )}
      </Card>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  card: { padding: 14, gap: 8 },
  row: { flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between', gap: 6 },
  title: { color: colors.text, fontWeight: '700', fontSize: 16 },
  patient: { color: colors.text, fontWeight: '600', fontSize: 15 },
  detail: { color: '#465775', fontSize: 14 },
  pending: { color: '#884500', backgroundColor: '#FFF0DB', fontWeight: '600', fontSize: 13, borderRadius: 14, paddingVertical: 4, paddingHorizontal: 8 },
  missed: { color: '#AB2929', fontSize: 14, fontWeight: '600' },
  track: { backgroundColor: colors.border, borderRadius: 4, overflow: 'hidden' },
})

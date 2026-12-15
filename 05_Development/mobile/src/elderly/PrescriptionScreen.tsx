import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useIsFocused, useRoute, type RouteProp } from '@react-navigation/native'
import { useEffect, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '../api/client'
import {
  fetchMedicationAdherence, fetchMedicationDoses, fetchPrescriptions,
  type MedicationAdherence, type MedicationDose, type Prescription,
} from '../api/common/medication'
import { Card } from '../components/Card'
import { datePart, timePart } from '../components/dates'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import type { MedicationRoutes } from './MedicationScreen'
import { isOngoingPrescription, medicationDoseLabel, partitionMedicationSchedule, prescriptionEndDate } from './medicationSchedule'

function fullDate(date: string) {
  return date.split('-').reverse().join('/')
}

function lastDay(start: string, days: number) {
  return datePart(new Date(Date.parse(start) + (days - 1) * 86400000).toISOString())
}

export function PrescriptionScreen() {
  const { patientId } = useRoute<RouteProp<MedicationRoutes, 'Prescriptions'>>().params
  return <PrescriptionDetails patientId={patientId} />
}

export function PrescriptionDetails({ patientId, family = false }: { patientId: number, family?: boolean }) {
  const [days, setDays] = useState(7)
  const [prescriptions, setPrescriptions] = useState<Prescription[]>([])
  const [adherence, setAdherence] = useState<(MedicationAdherence & { days: number, patientId: number }) | null>(null)
  const [doses, setDoses] = useState<MedicationDose[]>([])
  const [expanded, setExpanded] = useState<number | null>(null)
  const [error, setError] = useState(false)
  const [attempt, setAttempt] = useState(0)
  const [refreshing, setRefreshing] = useState(false)
  const focused = useIsFocused()
  const [today, setToday] = useState('')
  const [now, setNow] = useState('')

  useEffect(() => {
    if (!focused) return
    let request = 0
    let day = ''
    let loading = false
    async function load() {
      if (loading) return
      loading = true
      const id = ++request
      const time = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19)
      setNow(time)
      day = datePart(time)
      const from = datePart(new Date(Date.parse(day) - (days - 1) * 86400000).toISOString()) + 'T00:00:00'
      const to = day + 'T23:59:59'
      setError(false)
      try {
        const [orders, report, schedule] = await Promise.all([
          fetchPrescriptions(patientId),
          fetchMedicationAdherence(patientId, from, to),
          fetchMedicationDoses(patientId, from, to),
        ])
        if (id !== request) return
        setToday(day)
        setPrescriptions(orders)
        setDoses(schedule)
        setAdherence({ ...report, days, patientId })
      } catch (error) {
        if (id === request) {
          // Access failures must not leave another patient's medical data visible.
          if (error instanceof ApiError && error.status === 403) setAdherence(null)
          setError(true)
        }
      } finally {
        loading = false
        if (id === request) setRefreshing(false)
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
      request++
      clearInterval(timer)
      subscription.remove()
    }
  }, [focused, patientId, attempt, days])

  const currentReport = adherence?.patientId === patientId ? adherence : null
  if (error && !currentReport) return (
    <View style={styles.center}>
      <Text style={styles.name}>Chưa tải được đơn thuốc và báo cáo uống thuốc.</Text>
      <PrimaryButton label="Thử lại" onPress={() => setAttempt(attempt + 1)} />
    </View>
  )
  if (!currentReport) return <ActivityIndicator style={styles.center} color={colors.primary} />

  const missed = doses.filter(dose => dose.status === 'Missed')
  const todayDoses = partitionMedicationSchedule(doses, prescriptions, today, '').today
  const completed = currentReport.takenDoses + currentReport.missedDoses
  const orders = prescriptions.map(order => {
    const items = order.items.filter(item => item.current)
    const end = prescriptionEndDate(order)
    const ongoing = isOngoingPrescription(order, today)
    let status = 'Đang dùng'
    if (order.status === 'Cancelled') status = 'Đã dừng'
    else if (order.status === 'Completed' || end < today) status = 'Đã kết thúc'
    else if (order.startDate > today) status = 'Sắp dùng'
    return { ...order, items, end, ongoing, label: status }
  })
  const current = orders.filter(order => order.ongoing)
  const history = orders.filter(order => !order.ongoing)

  function details(order: typeof orders[number]) {
    return (
      <>
        <Text style={styles.detail}>{order.doctorName ? order.doctorName + ' · ' : ''}Đến {fullDate(order.end)}</Text>
        {order.items.map(item => (
          <View key={item.itemId} style={styles.item}>
            <View style={styles.icon}><MaterialCommunityIcons name="pill" size={21} color="#975000" /></View>
            <View style={styles.info}>
              <Text style={styles.name}>{item.viName?.trim() || item.medicineName}</Text>
              {!!item.viName?.trim() && <Text style={styles.detail}>{item.medicineName}</Text>}
              <Text style={styles.detail}>{item.dosage} {item.unit} · {item.scheduleTimes.replace(/,/g, ', ')}</Text>
              {!!item.instructions && <Text style={styles.detail}>{item.instructions}</Text>}
              <Text style={styles.detail}>{item.durationDays} ngày{lastDay(order.startDate, item.durationDays) < today && order.ongoing ? ' · Đã kết thúc' : ''}</Text>
            </View>
          </View>
        ))}
        {!!order.notes && <Text style={styles.detail}>Ghi chú: {order.notes}</Text>}
      </>
    )
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={() => { setRefreshing(true); setAttempt(value => value + 1) }} />}>
      {error && <Text accessibilityLiveRegion="polite" style={styles.detail}>Chưa cập nhật được dữ liệu mới. Kéo xuống để thử lại.</Text>}
      {current.length === 0 && <Card><Text style={styles.name}>Chưa có đơn thuốc đang dùng.</Text></Card>}
      {current.map(order => (
        <Card key={order.prescriptionId} style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.name}>Đơn thuốc {fullDate(order.startDate)}</Text>
            <Text style={styles.badge}>{order.label}</Text>
          </View>
          {details(order)}
        </Card>
      ))}
      <Card style={styles.card}>
        <Text style={styles.name}>Tuân thủ uống thuốc {days} ngày qua</Text>
        {family && (
          <View style={styles.periods}>
            {[7, 30].map(period => (
              <Pressable key={period} accessibilityRole="button" accessibilityState={{ selected: days === period }}
                style={[styles.period, days === period && styles.selected]} onPress={() => setDays(period)}>
                <Text style={[styles.periodText, days === period && styles.selectedText]}>{period} ngày</Text>
              </Pressable>
            ))}
          </View>
        )}
        {currentReport.days !== days ? <ActivityIndicator color={colors.primary} /> :
          completed === 0 ? <Text style={styles.detail}>Chưa có liều đã uống hoặc quên uống.</Text> : (
          <>
            <View style={styles.row}>
              <Text style={styles.rate}>{Math.round(currentReport.adherenceRate)}%</Text>
              <Text style={styles.detail}>{currentReport.takenDoses}/{completed} liều đã uống</Text>
            </View>
            <View style={styles.track}><View style={{ backgroundColor: colors.success, width: `${currentReport.adherenceRate}%`, height: 8 }} /></View>
            {missed.length > 0 && (
              <Text style={styles.detail}>Quên uống {missed.length} liều</Text>
            )}
          </>
        )}
      </Card>
      {history.length > 0 && (
        <Card style={styles.card}>
          <Text style={styles.name}>Đơn thuốc trước</Text>
          {history.map(order => {
            const open = expanded === order.prescriptionId
            return (
              <View key={order.prescriptionId} style={styles.card}>
                <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }}
                  style={[styles.row, styles.history]} onPress={() => setExpanded(open ? null : order.prescriptionId)}>
                  <Text style={styles.name}>Đơn {fullDate(order.startDate)}</Text>
                  <Text style={styles.detail}>{order.label} {open ? '⌃' : '⌄'}</Text>
                </Pressable>
                {open && details(order)}
              </View>
            )
          })}
        </Card>
      )}
      {family && (
        <Card style={styles.card}>
          <Text style={styles.name}>Hôm nay</Text>
          {todayDoses.length === 0 && <Text style={styles.detail}>Hôm nay không có lịch uống thuốc.</Text>}
          {todayDoses.map(dose => {
            const taken = dose.status === 'Taken'
            const missed = dose.status === 'Missed'
            const statusStyle = taken ? styles.success : missed ? styles.danger : styles.pending
            return (
              <View key={dose.doseId} style={styles.dose}>
                <View style={[styles.statusIcon, { backgroundColor: statusStyle.backgroundColor }]}>
                  <MaterialCommunityIcons name={taken ? 'check' : missed ? 'close' : 'clock-outline'}
                    color={statusStyle.color} size={18} />
                </View>
                <View style={styles.info}>
                  <Text style={styles.name}>{timePart(dose.scheduledAt)}</Text>
                  {!!dose.viName?.trim() && <Text style={styles.doseLabel}>{dose.viName.trim()}</Text>}
                  <Text style={styles.detail}>{dose.medicineName || 'Chưa có tên thuốc'}</Text>
                </View>
                <Text style={[styles.badge, statusStyle]}>● {medicationDoseLabel(dose, now)}</Text>
              </View>
            )
          })}
        </Card>
      )}
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  periods: { flexDirection: 'row', padding: 3, backgroundColor: colors.background, borderRadius: radius.md },
  period: { flex: 1, minHeight: 44, justifyContent: 'center', alignItems: 'center', borderRadius: radius.md },
  periodText: { color: colors.text, fontWeight: '600', fontSize: 15 },
  selected: { backgroundColor: colors.primary },
  selectedText: { color: colors.textOnPrimary },
  dose: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  doseLabel: { fontSize: 15, color: colors.text, fontWeight: '600' },
  statusIcon: { borderRadius: 16, padding: 6 },
  success: { color: '#11673E', backgroundColor: colors.successSoft },
  danger: { color: '#AB2929', backgroundColor: colors.dangerSoft },
  pending: { color: '#884500', backgroundColor: '#FFF0DB' },
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', padding: 20, gap: 14 },
  content: { padding: 14, gap: 12, paddingBottom: 32 },
  card: { gap: 10 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 6 },
  item: { flexDirection: 'row', gap: 10, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 10 },
  info: { flex: 1, gap: 3 },
  icon: { alignSelf: 'flex-start', padding: 9, backgroundColor: '#FFF0DB', borderRadius: radius.md },
  name: { fontSize: 17, fontWeight: '700', color: colors.text },
  detail: { fontSize: 15, color: '#465775' },
  badge: { fontSize: 14, fontWeight: '600', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 16, color: '#11673E', backgroundColor: colors.successSoft },
  track: { backgroundColor: colors.border, borderRadius: 4, overflow: 'hidden' },
  rate: { fontSize: 30, fontWeight: '700', color: '#11673E' },
  history: { minHeight: 48, borderTopWidth: 1, borderTopColor: colors.border },
})

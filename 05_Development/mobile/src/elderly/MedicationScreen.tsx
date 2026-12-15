import { MaterialCommunityIcons } from '@expo/vector-icons'
import { useIsFocused, useNavigation, type NavigationProp } from '@react-navigation/native'
import { useCallback, useEffect, useRef, useState } from 'react'
import { ActivityIndicator, AppState, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native'
import { ApiError } from '../api/client'
import { confirmMedicationDose, fetchMedicationDoses, fetchPrescriptions, type MedicationDose, type Prescription } from '../api/common/medication'
import { Card } from '../components/Card'
import { datePart, isoWeekday, timePart } from '../components/dates'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { useBookablePatients } from '../components/useBookablePatients'
import { medicationDoseLabel, partitionMedicationSchedule } from './medicationSchedule'

export type MedicationRoutes = { Medication: undefined, Prescriptions: { patientId: number } }

const weekdays = ['', 'Thứ hai', 'Thứ ba', 'Thứ tư', 'Thứ năm', 'Thứ sáu', 'Thứ bảy', 'Chủ nhật']
const confirmationLeadTimeMs = 5 * 60 * 60 * 1000

// The API uses clinic wall time (UTC+7) without an offset.
function clinicTime() {
  return new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 19)
}

export function MedicationScreen() {
  const people = useBookablePatients()
  return <MedicationSchedule people={people} />
}

export function MedicationSchedule({ home = false, people, refreshKey = 0, onRefreshComplete }: {
  home?: boolean
  people: ReturnType<typeof useBookablePatients>
  refreshKey?: number
  onRefreshComplete?: () => void
}) {
  const navigation = useNavigation<NavigationProp<MedicationRoutes>>()
  const focused = useIsFocused()
  const patientId = people.selected?.patientId
  const [now, setNow] = useState(clinicTime)
  const today = datePart(now)
  const yesterday = datePart(new Date(Date.parse(today) - 86400000).toISOString())
  const [loaded, setLoaded] = useState<{ patientId: number, day: string, doses: MedicationDose[], orders: Prescription[] } | null>(null)
  const data = loaded && loaded.patientId === patientId && loaded.day === today ? loaded : null
  const doses = data?.doses ?? []
  const [historyOpen, setHistoryOpen] = useState(false)
  const [revision, setRevision] = useState(0)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')
  const [feedback, setFeedback] = useState<{ day: string, message: string } | null>(null)
  const notice = feedback?.day === today ? feedback.message : ''
  const [saving, setSaving] = useState<number | null>(null)
  const submitting = useRef(false)
  const request = useRef<symbol | null>(null)

  const load = useCallback(async (background = false) => {
    if (patientId === undefined || submitting.current) { onRefreshComplete?.(); return }
    if (background && request.current !== null) return
    const id = Symbol()
    request.current = id
    if (!background) setLoading(true)
    try {
      const [rows, orders] = await Promise.all([
        fetchMedicationDoses(patientId, (home ? today : yesterday) + 'T00:00:00', today + 'T23:59:59'),
        fetchPrescriptions(patientId),
      ])
      if (id === request.current) {
        setLoaded({ patientId, day: today, doses: rows, orders })
        setError('')
      }
    } catch (e) {
      if (id !== request.current) return
      if (e instanceof ApiError && e.status === 403) {
        setLoaded(null)
        setError('Tài khoản này không có quyền xem lịch uống thuốc này.')
      } else {
        setError('Chưa tải được lịch uống thuốc. Vui lòng thử lại.')
      }
    } finally {
      if (id === request.current) { request.current = null; setLoading(false); onRefreshComplete?.() }
    }
  }, [home, patientId, today, yesterday, onRefreshComplete])

  useEffect(() => {
    if (!focused) return
    function refresh() {
      const time = clinicTime()
      setNow(time)
      if (datePart(time) === today) void load(true)
    }
    refresh()
    const timer = setInterval(() => {
      if (AppState.currentState === 'active') refresh()
    }, 30000)
    const subscription = AppState.addEventListener('change', state => {
      if (state === 'active') refresh()
    })
    return () => {
      request.current = null
      clearInterval(timer)
      subscription.remove()
    }
  }, [focused, load, today, revision, refreshKey])

  async function confirm(dose: MedicationDose) {
    const time = clinicTime()
    if (submitting.current || loading || error || dose.status !== 'Pending') return
    if (datePart(dose.scheduledAt) !== datePart(time) ||
        Date.parse(dose.scheduledAt + '+07:00') > Date.parse(time + '+07:00') + confirmationLeadTimeMs) {
      setNow(time)
      return
    }
    submitting.current = true
    setSaving(dose.doseId)
    setFeedback(null)
    const id = Symbol()
    request.current = id
    try {
      const saved = await confirmMedicationDose(dose.doseId)
      if (request.current === id) {
        setLoaded(previous => previous && previous.patientId === patientId && previous.day === today
          ? { ...previous, doses: previous.doses.map(row => row.doseId === saved.doseId ? saved : row) } : previous)
      } else {
        setLoading(true)
        setRevision(value => value + 1)
      }
    } catch (e) {
      let message = 'Chưa rõ kết quả xác nhận. Vui lòng kiểm tra lại trạng thái liều thuốc.'
      if (e instanceof ApiError && e.status === 403) {
        message = 'Tài khoản này không có quyền xác nhận liều thuốc này.'
      } else if (e instanceof ApiError && (e.code === 'MEDICATION_DOSE_NOT_PENDING' ||
        e.code === 'MEDICATION_DOSE_OUTSIDE_CONFIRMATION_WINDOW' || e.code === 'PRESCRIPTION_NOT_ACTIVE' || e.status === 404)) {
        message = 'Lịch uống thuốc đã thay đổi. Vui lòng kiểm tra lại.'
      }
      setFeedback({ day: today, message })
      setLoading(true)
      setRevision(value => value + 1)
    } finally {
      submitting.current = false
      if (request.current === id) request.current = null
      setSaving(null)
    }
  }

  if (people.loading || (patientId !== undefined && !data && !error)) {
    return <View style={styles.center}><ActivityIndicator color={colors.primary} /><Text style={styles.detail}>Đang tải lịch uống thuốc…</Text></View>
  }
  if (people.error || (error && !data)) {
    return <View style={styles.center}>
      {notice && <Text style={styles.detail}>{notice}</Text>}
      <Text style={styles.name}>{people.error ? 'Chưa tải được hồ sơ.' : error}</Text>
      <PrimaryButton label="Thử lại" onPress={people.error ? people.reload : () => void load()} />
    </View>
  }
  if (patientId === undefined) {
    return <View style={styles.center}><Text style={styles.name}>Chưa tìm thấy hồ sơ bệnh nhân.</Text></View>
  }

  const { today: schedule, yesterdayMissed: missed, history } = partitionMedicationSchedule(
    doses, data?.orders ?? [], today, yesterday)
  const taken = schedule.filter(dose => dose.status === 'Taken').length

  const next = schedule.find(dose => dose.status === 'Pending')
  const visible = home ? schedule.filter(dose => dose === next) : schedule
  const cards = visible.map(dose => {
    const label = medicationDoseLabel(dose, now)
    let badge = styles.pending
    if (dose.status === 'Taken') {
      badge = styles.taken
    } else if (dose.status === 'Missed') {
      badge = styles.missed
    }
    const viName = dose.viName?.trim()
    const amount = dose.dosage ? [dose.dosage, dose.unit].filter(Boolean).join(' ') : ''
    const detail = [amount, dose.instructions].filter(Boolean).join(' · ')
    return (
      <Card key={dose.doseId} style={styles.card}>
        <View style={styles.row}>
          <Text style={home ? styles.nextTime : styles.time}>{home ? 'Liều kế tiếp · ' : ''}{timePart(dose.scheduledAt)}</Text>
          <Text style={[styles.badge, badge, home && styles.compactBadge]}>{home && '● '}{label}</Text>
        </View>
        <View style={styles.medicine}>
          <View style={styles.icon}><MaterialCommunityIcons name="pill" size={22} color="#975000" /></View>
          <View style={styles.info}>
            <Text style={home ? styles.nextName : styles.name}>{viName || dose.medicineName || 'Chưa có tên thuốc'}</Text>
            {!!viName && !!dose.medicineName && <Text style={styles.detail}>{dose.medicineName}</Text>}
            {!!detail && <Text style={home ? styles.summary : styles.detail}>{detail}</Text>}
          </View>
        </View>
        {dose.status === 'Pending' &&
          Date.parse(dose.scheduledAt + '+07:00') <= Date.parse(now + '+07:00') + confirmationLeadTimeMs && (
          <PrimaryButton label="Xác nhận đã uống" onPress={() => confirm(dose)}
            busy={saving === dose.doseId} disabled={saving !== null || !!error} />
        )}
      </Card>
    )
  })

  if (home) {
    return (
      <>
        {notice && <Text accessibilityLiveRegion="polite" style={styles.detail}>{notice}</Text>}
        {!!error && <><Text accessibilityLiveRegion="polite" style={styles.detail}>{error}</Text>
          <PrimaryButton label="Thử lại" onPress={() => void load()} /></>}
        {cards}
        <Card style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.name}>Thuốc hôm nay</Text>
            {schedule.length > 0 && <Text style={styles.summary}>{taken}/{schedule.length} liều</Text>}
          </View>
          {schedule.length === 0 ? <Text style={styles.detail}>Hôm nay không có lịch uống thuốc.</Text> : (
            <View style={styles.track}>
              <View style={{ height: 7, backgroundColor: colors.success, width: `${taken / schedule.length * 100}%` }} />
            </View>
          )}
          {schedule.slice(0, 3).map(dose => {
            const taken = dose.status === 'Taken'
            const missed = dose.status === 'Missed'
            const badge = taken ? styles.taken : missed ? styles.missed : styles.pending
            return (
              <View key={dose.doseId} style={styles.summaryRow}>
                <View style={[styles.statusIcon, { backgroundColor: badge.backgroundColor }]}>
                  <MaterialCommunityIcons name={taken ? 'check' : missed ? 'close' : 'clock-outline'} size={17} color={badge.color} />
                </View>
                <View style={styles.info}>
                  <Text style={styles.summaryTime}>{timePart(dose.scheduledAt)}</Text>
                  {!!dose.viName?.trim() && <Text style={styles.summaryLabel}>{dose.viName.trim()}</Text>}
                  <Text style={styles.summary}>{dose.medicineName || 'Chưa có tên thuốc'}</Text>
                </View>
                <Text style={[styles.badge, badge, styles.compactBadge]}>● {medicationDoseLabel(dose, now)}</Text>
              </View>
            )
          })}
          <Pressable style={styles.link} accessibilityRole="button" onPress={() => navigation.navigate('Medication')}>
            <Text style={styles.linkText}>Xem lịch uống thuốc</Text>
          </Pressable>
        </Card>
      </>
    )
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}
      refreshControl={<RefreshControl refreshing={loading && !!data} onRefresh={() => void load()} enabled={saving === null} />}>
      <View style={styles.row}>
        <Text style={styles.name}>Hôm nay, {weekdays[isoWeekday(today)]}{'\n'}{today.split('-').reverse().join('/')}</Text>
        {schedule.length > 0 && <Text style={[styles.badge, styles.taken]}>{taken}/{schedule.length} liều</Text>}
      </View>
      {notice && <Text accessibilityLiveRegion="polite" style={styles.detail}>{notice}</Text>}
      {!!error && <Text accessibilityLiveRegion="polite" style={styles.detail}>{error} Kéo xuống để cập nhật.</Text>}
      {schedule.length === 0 && <Card><Text style={styles.name}>Hôm nay không có lịch uống thuốc.</Text></Card>}
      {cards}
      {missed.length > 0 && (
        <Card style={styles.card}>
          <View style={styles.row}>
            <Text style={styles.name}>Hôm qua</Text>
            <Text style={[styles.badge, styles.missed]}>Quên uống</Text>
          </View>
          {missed.map(dose => (
            <View key={dose.doseId} style={styles.info}>
              {!!dose.viName?.trim() && <Text style={styles.name}>{dose.viName.trim()}</Text>}
              <Text style={styles.detail}>{dose.medicineName || 'Chưa có tên thuốc'} · {timePart(dose.scheduledAt)}</Text>
            </View>
          ))}
          <Text style={styles.detail}>Hãy bấm xác nhận ngay khi uống để người thân và bác sĩ nắm được.</Text>
        </Card>
      )}
      {history.length > 0 && <Card style={styles.card}>
        <Pressable style={styles.row} accessibilityRole="button" accessibilityState={{ expanded: historyOpen }}
          onPress={() => setHistoryOpen(value => !value)}>
          <Text style={styles.name}>Lịch sử uống thuốc</Text>
          <MaterialCommunityIcons name={historyOpen ? 'chevron-up' : 'chevron-down'} size={22} color={colors.textMuted} />
        </Pressable>
        {historyOpen && <>
          <Text style={styles.summary}>Liều đã uống và bỏ lỡ của các đơn không còn đang dùng.</Text>
          {[today, yesterday].map(day => {
            const rows = history.filter(row => datePart(row.dose.scheduledAt) === day)
            if (rows.length === 0) return null
            return <View key={day} style={styles.card}>
              <Text style={styles.name}>{day === today ? 'Hôm nay' : 'Hôm qua'} · {day.split('-').reverse().join('/')}</Text>
              {rows.map(({ dose, courseLabel }) => <View key={dose.doseId} style={styles.historyDose}>
                <View style={styles.row}>
                  <Text style={styles.time}>{timePart(dose.scheduledAt)}</Text>
                  <Text style={[styles.badge, dose.status === 'Taken' ? styles.taken : styles.missed]}>
                    {dose.status === 'Taken' ? 'Đã uống' : 'Quên uống'}</Text>
                </View>
                {!!dose.viName?.trim() && <Text style={styles.name}>{dose.viName.trim()}</Text>}
                <Text style={styles.detail}>{dose.medicineName || 'Chưa có tên thuốc'}</Text>
                <Text style={styles.summary}>{[dose.dosage, dose.unit].filter(Boolean).join(' ')}</Text>
                <Text style={styles.summary}>{dose.prescriptionId != null ? `Đơn #${dose.prescriptionId} · ` : ''}{courseLabel}</Text>
              </View>)}
            </View>
          })}
        </>}
      </Card>}
      <Pressable style={styles.link} accessibilityRole="button" onPress={() => navigation.navigate('Prescriptions', { patientId })}>
        <Text style={styles.linkText}>Xem đơn thuốc và tuân thủ</Text>
      </Pressable>
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  historyDose: { gap: 6, borderTopWidth: 1, borderTopColor: colors.border, paddingTop: 12 },
  nextTime: { color: '#465775', fontSize: 15, fontWeight: '600' },
  nextName: { color: colors.text, fontSize: 19, fontWeight: '700' },
  summaryRow: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  summaryTime: { color: colors.text, fontSize: 16, fontWeight: '700' },
  summaryLabel: { color: colors.text, fontSize: 15, fontWeight: '600' },
  summary: { color: '#465775', fontSize: 14 },
  compactBadge: { fontSize: 12, paddingHorizontal: 8, paddingVertical: 4 },
  statusIcon: { padding: 6, borderRadius: 16 },
  track: { backgroundColor: colors.border, borderRadius: 4, overflow: 'hidden' },
  link: { minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: radius.md, backgroundColor: colors.primarySoft },
  linkText: { color: colors.primaryDark, fontSize: 16, fontWeight: '700' },
  screen: { flex: 1, backgroundColor: colors.background },
  center: { flex: 1, justifyContent: 'center', padding: 24, gap: 16 },
  content: { padding: 16, gap: 12, paddingBottom: 28 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 },
  card: { gap: 12 },
  time: { fontSize: 22, fontWeight: '700', color: colors.text },
  name: { fontSize: 17, fontWeight: '700', color: colors.text },
  detail: { fontSize: 16, color: '#465775' },
  medicine: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  icon: { padding: 10, backgroundColor: '#FFF0DB', borderRadius: radius.md },
  info: { flex: 1, gap: 3 },
  badge: { fontSize: 14, fontWeight: '600', paddingHorizontal: 10, paddingVertical: 5, borderRadius: 16 },
  taken: { color: '#11673E', backgroundColor: colors.successSoft },
  pending: { color: '#884500', backgroundColor: '#FFF0DB' },
  missed: { color: '#AB2929', backgroundColor: colors.dangerSoft },
})

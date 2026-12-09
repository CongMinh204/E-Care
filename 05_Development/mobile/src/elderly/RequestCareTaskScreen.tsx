import { Ionicons } from '@expo/vector-icons'
import { useEffect, useMemo, useState } from 'react'
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import {
  createCareTask,
  fetchActiveTaskTypes,
  type ActiveCaregiverTaskType,
  type NextAvailablePayload,
} from '../api/common/careTasks'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/auth-context'
import { showNotice } from '../components/dialogs'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { PatientSwitcher } from '../components/PatientSwitcher'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { useBookablePatients } from '../components/useBookablePatients'
import { errorKey, useI18n } from '../i18n/context'

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function toLocalIso(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}T${pad2(
    date.getHours(),
  )}:${pad2(date.getMinutes())}:00`
}

function formatTime(isoOrDate: string | Date): string {
  const d = typeof isoOrDate === 'string' ? new Date(isoOrDate) : isoOrDate
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function formatDayShort(date: Date, idx: number): { top: string; bottom: string } {
  if (idx === 0) return { top: 'Hôm nay', bottom: `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}` }
  if (idx === 1) return { top: 'Ngày mai', bottom: `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}` }
  const days = ['CN', 'T2', 'T3', 'T4', 'T5', 'T6', 'T7']
  return {
    top: days[date.getDay()],
    bottom: `${pad2(date.getDate())}/${pad2(date.getMonth() + 1)}`,
  }
}

function buildNextDays(count: number): Date[] {
  const base = new Date()
  base.setHours(0, 0, 0, 0)
  return Array.from({ length: count }, (_, i) => {
    const d = new Date(base)
    d.setDate(base.getDate() + i)
    return d
  })
}

function defaultSchedule(): { dayIndex: number; startMinutes: number } {
  const now = new Date()
  const mins = now.getHours() * 60 + now.getMinutes() + 30
  const rounded = Math.ceil(mins / 30) * 30
  if (rounded > 20 * 60) {
    return { dayIndex: 1, startMinutes: 8 * 60 }
  }
  return { dayIndex: 0, startMinutes: Math.max(rounded, 7 * 60) }
}

/** ND_DatDichVu (Elderly) & NN_DatDichVu (Family Member) — UC-28. */
export function RequestCareTaskScreen({ navigation, route }: any) {
  const { user } = useAuth()
  const { t } = useI18n()
  const isFamily = user?.role === 'FAMILY_MEMBER'

  const patientState = useBookablePatients(route?.params?.patientId)
  const [taskTypes, setTaskTypes] = useState<ActiveCaregiverTaskType[]>([])
  const [typesLoading, setTypesLoading] = useState(true)
  const [typesError, setTypesError] = useState<string | null>(null)

  const days = useMemo(() => buildNextDays(7), [])
  const initialSchedule = useMemo(() => defaultSchedule(), [])
  const [selectedTypeId, setSelectedTypeId] = useState<number | null>(null)
  const [dayIndex, setDayIndex] = useState(initialSchedule.dayIndex)
  const [startMinutes, setStartMinutes] = useState<number>(initialSchedule.startMinutes)
  const [note, setNote] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)

  const loadTypes = async () => {
    setTypesLoading(true)
    setTypesError(null)
    try {
      const list = await fetchActiveTaskTypes()
      setTaskTypes(list)
      if (list.length > 0) {
        setSelectedTypeId((prev) => prev ?? list[0].id)
      }
    } catch (e) {
      setTypesError(e instanceof ApiError ? e.code : 'UNKNOWN')
    } finally {
      setTypesLoading(false)
    }
  }

  useEffect(() => {
    void loadTypes()
  }, [])

  const selectedType = useMemo(
    () => taskTypes.find((item) => item.id === selectedTypeId) ?? null,
    [taskTypes, selectedTypeId],
  )

  const preferredStartDate = useMemo(() => {
    const d = new Date(days[dayIndex])
    d.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0)
    return d
  }, [days, dayIndex, startMinutes])

  const preferredEndDate = useMemo(() => {
    const dur = selectedType?.estimatedDurationMin ?? 60
    return new Date(preferredStartDate.getTime() + dur * 60 * 1000)
  }, [preferredStartDate, selectedType])

  const adjustStart = (deltaMinutes: number) => {
    setStartMinutes((prev) => Math.min(Math.max(prev + deltaMinutes, 6 * 60), 21 * 60))
    setErrorBanner(null)
  }

  const handleSubmit = async () => {
    setErrorBanner(null)
    if (isFamily && !patientState.selected) {
      setErrorBanner('Vui lòng chọn người cao tuổi đã liên kết.')
      return
    }
    if (!selectedType) {
      setErrorBanner('Vui lòng chọn loại dịch vụ chăm sóc.')
      return
    }
    if (preferredStartDate.getTime() < Date.now() - 60_000) {
      setErrorBanner('Giờ bắt đầu phải từ thời điểm hiện tại trở đi.')
      return
    }

    setSubmitting(true)
    try {
      const created = await createCareTask({
        patientId: isFamily ? patientState.selected?.patientId : undefined,
        caregiverTaskTypeId: selectedType.id,
        preferredStart: toLocalIso(preferredStartDate),
        preferredEnd: toLocalIso(preferredEndDate),
        requestNote: note.trim() || undefined,
      })
      showNotice(
        'Đặt dịch vụ thành công',
        `Hệ thống đã phân công người chăm sóc: ${created.assignedCaregiverName ?? 'Nhân viên trung tâm'} (${formatTime(
          created.preferredStart,
        )} - ${formatTime(created.preferredEnd)}).`,
        () => navigation.navigate('Main', { screen: 'Services' }),
        'Xem dịch vụ',
      )
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_AVAILABLE_CAREGIVER') {
        const payload = e.payload as NextAvailablePayload | undefined
        if (payload?.nextAvailableInMinutes != null && payload?.nextAvailableAt) {
          setErrorBanner(
            `Hiện đã hết nhân viên rảnh trong khung giờ này. Dự kiến còn ${payload.nextAvailableInMinutes} phút nữa (từ ${formatTime(
              payload.nextAvailableAt,
            )}) sẽ có nhân viên trống.`,
          )
        } else {
          setErrorBanner('Hiện chưa có nhân viên chăm sóc nào đang hoạt động trong hệ thống.')
        }
      } else {
        setErrorBanner(e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN'))
      }
    } finally {
      setSubmitting(false)
    }
  }

  if ((isFamily && patientState.loading) || typesLoading) return <LoadingView />
  if (isFamily && patientState.error) {
    return <ErrorBox code={patientState.error} onRetry={patientState.reload} />
  }
  if (typesError) {
    return <ErrorBox code={typesError} onRetry={loadTypes} />
  }

  if (isFamily && !patientState.selected) {
    return (
      <View style={styles.emptyWrap}>
        <Ionicons name="people-outline" size={44} color={colors.textMuted} />
        <Text style={styles.emptyTitle}>Chưa liên kết người cao tuổi</Text>
        <Text style={styles.emptySub}>
          Bạn cần liên kết với người cao tuổi trước khi đặt dịch vụ chăm sóc tại nhà.
        </Text>
        <PrimaryButton
          label="Đi tới Liên kết người cao tuổi"
          onPress={() => navigation.navigate('FamilyLinks')}
        />
      </View>
    )
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {isFamily && patientState.selected && (
        <PatientSwitcher
          patients={patientState.patients}
          selected={patientState.selected}
          onSelect={patientState.select}
        />
      )}

      <View style={styles.infoBanner}>
        <Ionicons name="information-circle-outline" size={20} color={colors.primary} />
        <Text style={styles.infoBannerText}>
          Hệ thống tự chọn người chăm sóc đang rảnh vào khung giờ bạn chọn.
        </Text>
      </View>

      {/* Service grid (2 columns) */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Chọn loại dịch vụ</Text>
        {taskTypes.length === 0 ? (
          <Text style={styles.muted}>Hiện chưa có dịch vụ nào đang hoạt động.</Text>
        ) : (
          <View style={styles.grid}>
            {taskTypes.map((item) => {
              const active = item.id === selectedTypeId
              return (
                <Pressable
                  key={item.id}
                  style={[styles.serviceCard, active && styles.serviceCardActive]}
                  onPress={() => {
                    setSelectedTypeId(item.id)
                    setErrorBanner(null)
                  }}
                >
                  <Text style={[styles.serviceName, active && styles.serviceNameActive]}>
                    {item.taskName}
                  </Text>
                  <Text style={[styles.serviceDuration, active && styles.serviceDurationActive]}>
                    {item.estimatedDurationMin} phút
                  </Text>
                </Pressable>
              )
            })}
          </View>
        )}
      </View>

      {/* Date picker */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Chọn ngày</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip}>
          {days.map((d, idx) => {
            const label = formatDayShort(d, idx)
            const active = idx === dayIndex
            return (
              <Pressable
                key={idx}
                style={[styles.dayChip, active && styles.dayChipActive]}
                onPress={() => {
                  setDayIndex(idx)
                  setErrorBanner(null)
                }}
              >
                <Text style={[styles.dayTop, active && styles.dayTextActive]}>{label.top}</Text>
                <Text style={[styles.dayBottom, active && styles.dayTextActive]}>{label.bottom}</Text>
              </Pressable>
            )
          })}
        </ScrollView>
      </View>

      {/* Start & auto-computed end time */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Thời gian thực hiện</Text>
        <View style={styles.timeCard}>
          <View style={styles.timeRow}>
            <Text style={styles.timeLabel}>Bắt đầu lúc</Text>
            <View style={styles.stepper}>
              <Pressable style={styles.stepBtn} onPress={() => adjustStart(-15)}>
                <Ionicons name="remove" size={18} color={colors.text} />
              </Pressable>
              <Text style={styles.timeValue}>{formatTime(preferredStartDate)}</Text>
              <Pressable style={styles.stepBtn} onPress={() => adjustStart(15)}>
                <Ionicons name="add" size={18} color={colors.text} />
              </Pressable>
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.timeRow}>
            <Text style={styles.timeLabel}>Kết thúc lúc (tự tính)</Text>
            <Text style={styles.timeEndValue}>
              {formatTime(preferredEndDate)} ({selectedType?.estimatedDurationMin ?? 60} phút)
            </Text>
          </View>
        </View>
      </View>

      {/* Note */}
      <View style={styles.section}>
        <Text style={styles.sectionTitle}>Ghi chú cho người chăm sóc</Text>
        <TextInput
          style={styles.textarea}
          value={note}
          onChangeText={setNote}
          placeholder="Ví dụ: cần nước ấm"
          multiline
          numberOfLines={3}
          textAlignVertical="top"
        />
      </View>

      {errorBanner && (
        <View style={styles.errorBanner}>
          <Ionicons name="alert-circle-outline" size={20} color="#991b1b" />
          <Text style={styles.errorBannerText}>{errorBanner}</Text>
        </View>
      )}

      <PrimaryButton
        label={submitting ? 'Đang gửi yêu cầu...' : 'Gửi yêu cầu'}
        busy={submitting}
        onPress={handleSubmit}
      />
    </ScrollView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 16, paddingBottom: 32 },
  emptyWrap: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  emptySub: { fontSize: 14, color: colors.textMuted, textAlign: 'center' },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
  },
  infoBannerText: { flex: 1, fontSize: 13, color: '#1e40af', fontWeight: '500' },
  section: { gap: 8 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  muted: { fontSize: 14, color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10 },
  serviceCard: {
    width: '48%',
    backgroundColor: colors.card,
    borderRadius: radius.md,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: 12,
    gap: 6,
  },
  serviceCardActive: {
    backgroundColor: '#eff6ff',
    borderColor: colors.primary,
  },
  serviceName: { fontSize: 14, fontWeight: '700', color: colors.text },
  serviceNameActive: { color: colors.primary },
  serviceDuration: { fontSize: 12, color: colors.textMuted },
  serviceDurationActive: { color: '#1d4ed8', fontWeight: '600' },
  dayStrip: { gap: 8 },
  dayChip: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    minWidth: 74,
  },
  dayChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayTop: { fontSize: 12, fontWeight: '600', color: colors.textMuted },
  dayBottom: { fontSize: 14, fontWeight: '700', color: colors.text, marginTop: 2 },
  dayTextActive: { color: '#fff' },
  timeCard: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 12,
  },
  timeRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  timeLabel: { fontSize: 14, fontWeight: '600', color: colors.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
  },
  timeValue: { fontSize: 18, fontWeight: '800', color: colors.primary, minWidth: 56, textAlign: 'center' },
  timeEndValue: { fontSize: 15, fontWeight: '700', color: colors.textMuted },
  divider: { height: 1, backgroundColor: colors.border },
  textarea: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    fontSize: 14,
    color: colors.text,
    minHeight: 84,
  },
  errorBanner: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 8,
    backgroundColor: '#fee2e2',
    borderColor: '#fecaca',
    borderWidth: 1,
    borderRadius: radius.md,
    padding: 12,
  },
  errorBannerText: { flex: 1, fontSize: 13, color: '#991b1b', fontWeight: '600', lineHeight: 19 },
})

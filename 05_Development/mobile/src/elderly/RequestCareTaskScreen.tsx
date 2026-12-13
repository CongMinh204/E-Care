import { Ionicons } from '@expo/vector-icons'
import { useEffect, useMemo, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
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

const QUICK_START_SLOTS = [
  { label: '08:00', minutes: 8 * 60 },
  { label: '10:00', minutes: 10 * 60 },
  { label: '14:00', minutes: 14 * 60 },
  { label: '16:00', minutes: 16 * 60 },
  { label: '18:00', minutes: 18 * 60 },
]

const QUICK_DURATIONS = [
  { label: '1 giờ', minutes: 60 },
  { label: '1.5 giờ', minutes: 90 },
  { label: '2 giờ', minutes: 120 },
  { label: '3 giờ', minutes: 180 },
  { label: '4 giờ', minutes: 240 },
]

function pad2(n: number): string {
  return String(n).padStart(2, '0')
}

function formatVnd(amount: number): string {
  return `${Math.round(amount).toLocaleString('vi-VN')}đ`
}

function formatMinutesAsHHMM(totalMinutes: number): string {
  const safe = Math.max(0, Math.round(totalMinutes))
  const h = Math.floor(safe / 60)
  const m = safe % 60
  return `${pad2(h)}:${pad2(m)}`
}

function parseHHMMInput(raw: string): number | null {
  const cleaned = raw.trim().replace(/[^0-9:]/g, '')
  if (!cleaned) return null
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':')
    if (parts.length !== 2) return null
    const h = Number.parseInt(parts[0], 10)
    const m = parts[1] === '' ? 0 : Number.parseInt(parts[1], 10)
    if (!Number.isFinite(h) || !Number.isFinite(m) || h < 0 || h > 23 || m < 0 || m > 59) {
      return null
    }
    return h * 60 + m
  }
  if (/^\d{1,2}$/.test(cleaned)) {
    const h = Number.parseInt(cleaned, 10)
    if (h < 0 || h > 23) return null
    return h * 60
  }
  if (/^\d{3,4}$/.test(cleaned)) {
    const m = Number.parseInt(cleaned.slice(-2), 10)
    const h = Number.parseInt(cleaned.slice(0, -2), 10)
    if (h < 0 || h > 23 || m < 0 || m > 59) return null
    return h * 60 + m
  }
  return null
}

function formatDurationLabel(minutes: number): string {
  const hours = minutes / 60
  if (Number.isInteger(hours)) return `${hours} giờ`
  return `${hours.toFixed(1).replace(/\.0$/, '')} giờ`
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

function minValidTodayMinutes(): number | null {
  const now = new Date()
  const mins = now.getHours() * 60 + now.getMinutes() + 30
  const rounded = Math.ceil(mins / 30) * 30
  if (rounded > 20 * 60) return null
  return Math.max(rounded, 7 * 60)
}

function defaultSchedule(): { dayIndex: number; startMinutes: number } {
  const todayMin = minValidTodayMinutes()
  if (todayMin === null) {
    return { dayIndex: 1, startMinutes: 8 * 60 }
  }
  return { dayIndex: 0, startMinutes: todayMin }
}

/** ND_DatDichVu (Elderly) & NN_DatDichVu (Family Member) — UC-28 (multi-service + hourly pricing). */
export function RequestCareTaskScreen({ navigation, route }: any) {
  const { user } = useAuth()
  const { t } = useI18n()
  const isFamily = user?.role === 'FAMILY_MEMBER'

  const preselectedIds: number[] | undefined = route?.params?.serviceIds
  const patientState = useBookablePatients(route?.params?.patientId)
  const [taskTypes, setTaskTypes] = useState<ActiveCaregiverTaskType[]>([])
  const [typesLoading, setTypesLoading] = useState(true)
  const [typesError, setTypesError] = useState<string | null>(null)

  const days = useMemo(() => buildNextDays(7), [])
  const initialSchedule = useMemo(() => defaultSchedule(), [])
  const [selectedTypeIds, setSelectedTypeIds] = useState<number[]>([])
  const [dayIndex, setDayIndex] = useState(initialSchedule.dayIndex)
  const [startMinutes, setStartMinutes] = useState<number>(initialSchedule.startMinutes)
  const [startInput, setStartInput] = useState<string>(() =>
    formatMinutesAsHHMM(initialSchedule.startMinutes),
  )
  const [durationMinutes, setDurationMinutes] = useState<number>(60)
  const [durationInput, setDurationInput] = useState<string>('01:00')
  const [note, setNote] = useState('')

  const [submitting, setSubmitting] = useState(false)
  const [errorBanner, setErrorBanner] = useState<string | null>(null)
  const [suggestedSlot, setSuggestedSlot] = useState<string | null>(null)

  const loadTypes = async () => {
    setTypesLoading(true)
    setTypesError(null)
    try {
      const list = await fetchActiveTaskTypes()
      setTaskTypes(list)
      if (list.length > 0) {
        setSelectedTypeIds((prev) => {
          if (prev.length > 0) return prev
          if (preselectedIds && preselectedIds.length > 0) {
            const valid = preselectedIds.filter((id) => list.some((item) => item.id === id))
            if (valid.length > 0) return valid
          }
          return [list[0].id]
        })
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

  const selectedTypes = useMemo(
    () => taskTypes.filter((item) => selectedTypeIds.includes(item.id)),
    [taskTypes, selectedTypeIds],
  )

  const hourlyRateTotal = useMemo(
    () => selectedTypes.reduce((sum, item) => sum + (item.hourlyRate ?? 100_000), 0),
    [selectedTypes],
  )

  const estimatedCost = useMemo(
    () => Math.round(hourlyRateTotal * (durationMinutes / 60)),
    [hourlyRateTotal, durationMinutes],
  )

  const preferredStartDate = useMemo(() => {
    const d = new Date(days[dayIndex])
    d.setHours(Math.floor(startMinutes / 60), startMinutes % 60, 0, 0)
    return d
  }, [days, dayIndex, startMinutes])

  const preferredEndDate = useMemo(
    () => new Date(preferredStartDate.getTime() + durationMinutes * 60 * 1000),
    [preferredStartDate, durationMinutes],
  )

  const todayMinMinutes = minValidTodayMinutes()
  const isTodayDisabled = todayMinMinutes === null
  const hasOtherService = useMemo(
    () => selectedTypes.some((item) => item.taskName.toLowerCase().includes('khác')),
    [selectedTypes],
  )

  useEffect(() => {
    setStartInput(formatMinutesAsHHMM(startMinutes))
  }, [startMinutes])

  useEffect(() => {
    setDurationInput(formatMinutesAsHHMM(durationMinutes))
  }, [durationMinutes])

  const clampStart = (mins: number, targetDayIdx = dayIndex): number => {
    let next = Math.min(Math.max(mins, 6 * 60), 21 * 60)
    if (targetDayIdx === 0 && todayMinMinutes !== null && next < todayMinMinutes) {
      next = todayMinMinutes
    }
    return next
  }

  const clampDuration = (mins: number): number => Math.min(Math.max(mins, 30), 12 * 60)

  const commitStartInput = () => {
    const parsed = parseHHMMInput(startInput)
    if (parsed === null) {
      setStartInput(formatMinutesAsHHMM(startMinutes))
      return
    }
    const clamped = clampStart(parsed)
    setStartMinutes(clamped)
    setStartInput(formatMinutesAsHHMM(clamped))
    setErrorBanner(null)
    setSuggestedSlot(null)
  }

  const commitDurationInput = () => {
    const parsed = parseHHMMInput(durationInput)
    if (parsed === null) {
      setDurationInput(formatMinutesAsHHMM(durationMinutes))
      return
    }
    const clamped = clampDuration(parsed)
    setDurationMinutes(clamped)
    setDurationInput(formatMinutesAsHHMM(clamped))
    setErrorBanner(null)
    setSuggestedSlot(null)
  }

  const toggleService = (id: number) => {
    setErrorBanner(null)
    setSuggestedSlot(null)
    setSelectedTypeIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    )
  }

  const handleSelectDay = (idx: number) => {
    if (idx === 0 && isTodayDisabled) return
    setDayIndex(idx)
    if (idx === 0 && todayMinMinutes !== null && startMinutes < todayMinMinutes) {
      setStartMinutes(todayMinMinutes)
    }
    setErrorBanner(null)
    setSuggestedSlot(null)
  }

  const adjustStart = (deltaMinutes: number) => {
    setStartMinutes((prev) => clampStart(prev + deltaMinutes))
    setErrorBanner(null)
    setSuggestedSlot(null)
  }

  const adjustDuration = (deltaMinutes: number) => {
    setDurationMinutes((prev) => clampDuration(prev + deltaMinutes))
    setErrorBanner(null)
    setSuggestedSlot(null)
  }

  const applySuggestedSlot = () => {
    if (!suggestedSlot) return
    const target = new Date(suggestedSlot)
    if (Number.isNaN(target.getTime())) return
    const targetMidnight = new Date(target)
    targetMidnight.setHours(0, 0, 0, 0)
    const matchedIdx = days.findIndex((d) => d.getTime() === targetMidnight.getTime())
    if (matchedIdx >= 0) {
      setDayIndex(matchedIdx)
      setStartMinutes(target.getHours() * 60 + target.getMinutes())
      setErrorBanner(null)
      setSuggestedSlot(null)
    }
  }

  const handleSubmit = async () => {
    setErrorBanner(null)
    setSuggestedSlot(null)

    const parsedStart = parseHHMMInput(startInput)
    const effectiveStartMinutes = parsedStart !== null ? clampStart(parsedStart) : startMinutes
    const parsedDur = parseHHMMInput(durationInput)
    const effectiveDurationMinutes = parsedDur !== null ? clampDuration(parsedDur) : durationMinutes
    if (effectiveStartMinutes !== startMinutes) setStartMinutes(effectiveStartMinutes)
    if (effectiveDurationMinutes !== durationMinutes) setDurationMinutes(effectiveDurationMinutes)

    const effectiveStartDate = new Date(days[dayIndex])
    effectiveStartDate.setHours(
      Math.floor(effectiveStartMinutes / 60),
      effectiveStartMinutes % 60,
      0,
      0,
    )
    const effectiveEndDate = new Date(
      effectiveStartDate.getTime() + effectiveDurationMinutes * 60 * 1000,
    )

    if (isFamily && !patientState.selected) {
      setErrorBanner('Vui lòng chọn người cao tuổi đã liên kết.')
      return
    }
    if (selectedTypes.length === 0) {
      setErrorBanner('Vui lòng chọn ít nhất 1 loại dịch vụ chăm sóc.')
      return
    }
    if (hasOtherService && !note.trim()) {
      setErrorBanner('Bạn đã chọn "Dịch vụ khác". Vui lòng ghi rõ yêu cầu vào mục Ghi chú bên dưới.')
      return
    }
    if (effectiveStartDate.getTime() < Date.now() - 60_000) {
      setErrorBanner('Giờ bắt đầu phải từ thời điểm hiện tại trở đi.')
      return
    }

    setSubmitting(true)
    try {
      const created = await createCareTask({
        patientId: isFamily ? patientState.selected?.patientId : undefined,
        caregiverTaskTypeId: selectedTypes[0].id,
        caregiverTaskTypeIds: selectedTypes.map((item) => item.id),
        preferredStart: toLocalIso(effectiveStartDate),
        preferredEnd: toLocalIso(effectiveEndDate),
        requestNote: note.trim() || undefined,
      })
      showNotice(
        'Đặt dịch vụ thành công',
        `Đã phân công: ${created.assignedCaregiverName ?? 'Nhân viên trung tâm'} (${formatTime(
          created.preferredStart,
        )} - ${formatTime(created.preferredEnd)}).\nTổng tạm tính: ${formatVnd(
          created.estimatedCost ?? estimatedCost,
        )}.`,
        () => navigation.navigate('Main', { screen: 'Services' }),
        'Xem dịch vụ',
      )
    } catch (e) {
      if (e instanceof ApiError && e.code === 'NO_AVAILABLE_CAREGIVER') {
        const payload = e.payload as NextAvailablePayload | undefined
        if (payload?.nextAvailableInMinutes != null && payload?.nextAvailableAt) {
          setSuggestedSlot(payload.nextAvailableAt)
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
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {isFamily && patientState.selected && (
          <PatientSwitcher
            patients={patientState.patients}
            selected={patientState.selected}
            onSelect={patientState.select}
          />
        )}

        {/* Multi-select service grid */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <Text style={styles.sectionTitle}>
              Chọn loại dịch vụ (có thể chọn nhiều) <Text style={styles.requiredMark}>*</Text>
            </Text>
            {selectedTypes.length > 0 && (
              <View style={styles.countPill}>
                <Text style={styles.countPillText}>Đã chọn {selectedTypes.length}</Text>
              </View>
            )}
          </View>
          {taskTypes.length === 0 ? (
            <Text style={styles.muted}>Hiện chưa có dịch vụ nào đang hoạt động.</Text>
          ) : (
            <View style={styles.grid}>
              {taskTypes.map((item) => {
                const active = selectedTypeIds.includes(item.id)
                return (
                  <Pressable
                    key={item.id}
                    style={[styles.serviceCard, active && styles.serviceCardActive]}
                    onPress={() => toggleService(item.id)}
                  >
                    <View style={styles.serviceCardTop}>
                      <Text style={[styles.serviceName, active && styles.serviceNameActive]}>
                        {item.taskName}
                      </Text>
                      <Ionicons
                        name={active ? 'checkbox' : 'square-outline'}
                        size={22}
                        color={active ? colors.primary : colors.textMuted}
                      />
                    </View>
                    <Text style={[styles.serviceRate, active && styles.serviceRateActive]}>
                      {formatVnd(item.hourlyRate ?? 100_000)} / giờ
                    </Text>
                    {!!item.description && (
                      <Text style={styles.serviceDesc} numberOfLines={2}>
                        {item.description}
                      </Text>
                    )}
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
              const disabled = idx === 0 && isTodayDisabled
              return (
                <Pressable
                  key={idx}
                  disabled={disabled}
                  style={[
                    styles.dayChip,
                    active && styles.dayChipActive,
                    disabled && styles.chipDisabled,
                  ]}
                  onPress={() => handleSelectDay(idx)}
                >
                  <Text style={[styles.dayTop, active && styles.dayTextActive]}>{label.top}</Text>
                  <Text style={[styles.dayBottom, active && styles.dayTextActive]}>{label.bottom}</Text>
                </Pressable>
              )
            })}
          </ScrollView>
        </View>

        {/* Custom start time & rental duration */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Chọn giờ bắt đầu & thời lượng thuê</Text>
          <View style={styles.timeCard}>
            <View style={styles.timeRow}>
              <Text style={styles.timeLabel}>Bắt đầu lúc</Text>
              <View style={styles.stepper}>
                <Pressable style={styles.stepBtn} onPress={() => adjustStart(-15)}>
                  <Ionicons name="remove" size={20} color={colors.text} />
                </Pressable>
                <TextInput
                  style={styles.timeInput}
                  value={startInput}
                  onChangeText={(txt) => setStartInput(txt.replace(/[^0-9:]/g, '').slice(0, 5))}
                  onBlur={commitStartInput}
                  onSubmitEditing={commitStartInput}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  selectTextOnFocus
                  placeholder="08:00"
                />
                <Pressable style={styles.stepBtn} onPress={() => adjustStart(15)}>
                  <Ionicons name="add" size={20} color={colors.text} />
                </Pressable>
              </View>
            </View>

            <View style={styles.quickRow}>
              {QUICK_START_SLOTS.map((slot) => {
                const disabled = dayIndex === 0 && todayMinMinutes !== null && slot.minutes < todayMinMinutes
                const active = startMinutes === slot.minutes
                return (
                  <Pressable
                    key={slot.label}
                    disabled={disabled}
                    style={[
                      styles.quickChip,
                      active && styles.quickChipActive,
                      disabled && styles.chipDisabled,
                    ]}
                    onPress={() => {
                      setStartMinutes(slot.minutes)
                      setErrorBanner(null)
                      setSuggestedSlot(null)
                    }}
                  >
                    <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                      {slot.label}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <View style={styles.divider} />

            <View style={styles.timeRow}>
              <Text style={styles.timeLabel}>Thời lượng thuê</Text>
              <View style={styles.stepper}>
                <Pressable style={styles.stepBtn} onPress={() => adjustDuration(-30)}>
                  <Ionicons name="remove" size={20} color={colors.text} />
                </Pressable>
                <TextInput
                  style={styles.timeInput}
                  value={durationInput}
                  onChangeText={(txt) => setDurationInput(txt.replace(/[^0-9:]/g, '').slice(0, 5))}
                  onBlur={commitDurationInput}
                  onSubmitEditing={commitDurationInput}
                  keyboardType="numbers-and-punctuation"
                  maxLength={5}
                  selectTextOnFocus
                  placeholder="01:00"
                />
                <Pressable style={styles.stepBtn} onPress={() => adjustDuration(30)}>
                  <Ionicons name="add" size={20} color={colors.text} />
                </Pressable>
              </View>
            </View>

            <View style={styles.quickRow}>
              {QUICK_DURATIONS.map((dur) => {
                const active = durationMinutes === dur.minutes
                return (
                  <Pressable
                    key={dur.label}
                    style={[styles.quickChip, active && styles.quickChipActive]}
                    onPress={() => {
                      setDurationMinutes(dur.minutes)
                      setErrorBanner(null)
                      setSuggestedSlot(null)
                    }}
                  >
                    <Text style={[styles.quickChipText, active && styles.quickChipTextActive]}>
                      {dur.label}
                    </Text>
                  </Pressable>
                )
              })}
            </View>

            <View style={styles.divider} />

            <View style={styles.timeRow}>
              <Text style={styles.timeLabel}>Kết thúc lúc</Text>
              <Text style={styles.timeEndValue}>
                {formatTime(preferredEndDate)} ({formatDurationLabel(durationMinutes)})
              </Text>
            </View>
          </View>
        </View>

        {/* Live price summary */}
        <View style={styles.priceCard}>
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Dịch vụ đã chọn ({selectedTypes.length})</Text>
            <Text style={styles.priceValue}>{formatVnd(hourlyRateTotal)} / giờ</Text>
          </View>
          {selectedTypes.length > 0 && (
            <Text style={styles.priceSubList}>
              {selectedTypes
                .map((item) => `${item.taskName} (${formatVnd(item.hourlyRate ?? 100_000)}/h)`)
                .join(' + ')}
            </Text>
          )}
          <View style={styles.priceRow}>
            <Text style={styles.priceLabel}>Thời gian thuê</Text>
            <Text style={styles.priceValue}>× {formatDurationLabel(durationMinutes)}</Text>
          </View>
          <View style={styles.divider} />
          <View style={styles.priceRow}>
            <Text style={styles.priceTotalLabel}>Tạm tính</Text>
            <Text style={styles.priceTotalValue}>{formatVnd(estimatedCost)}</Text>
          </View>
        </View>

        {/* Note */}
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>
            {hasOtherService ? (
              <>
                Ghi chú cho người chăm sóc <Text style={styles.requiredMark}>*</Text> (ghi rõ yêu cầu cho Dịch vụ khác)
              </>
            ) : (
              'Ghi chú cho người chăm sóc'
            )}
          </Text>
          <TextInput
            style={styles.textarea}
            value={note}
            onChangeText={setNote}
            placeholder={
              hasOtherService
                ? 'Vui lòng mô tả cụ thể công việc bạn cần người chăm sóc hỗ trợ...'
                : 'Ví dụ: cần nước ấm, hỗ trợ đi dạo sân trước...'
            }
            multiline
            numberOfLines={3}
            textAlignVertical="top"
          />
        </View>

        {errorBanner && (
          <View style={styles.errorBanner}>
            <Ionicons name="alert-circle-outline" size={20} color="#991b1b" />
            <View style={{ flex: 1, gap: 8 }}>
              <Text style={styles.errorBannerText}>{errorBanner}</Text>
              {suggestedSlot && (
                <Pressable style={styles.suggestBtn} onPress={applySuggestedSlot}>
                  <Text style={styles.suggestBtnText}>
                    Chọn luôn khung giờ {formatTime(suggestedSlot)}
                  </Text>
                </Pressable>
              )}
            </View>
          </View>
        )}

        <PrimaryButton
          label={
            submitting
              ? 'Đang gửi yêu cầu...'
              : `Đặt dịch vụ · ${formatVnd(estimatedCost)}`
          }
          busy={submitting}
          disabled={selectedTypes.length === 0}
          onPress={handleSubmit}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 16, paddingBottom: 40 },
  emptyWrap: {
    flex: 1,
    backgroundColor: colors.background,
    justifyContent: 'center',
    alignItems: 'center',
    padding: 24,
    gap: 12,
  },
  emptyTitle: { fontSize: 18, fontWeight: '700', color: colors.text },
  emptySub: { fontSize: 15, color: colors.textMuted, textAlign: 'center' },
  section: { gap: 10 },
  sectionHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  sectionTitle: { fontSize: 16, fontWeight: '700', color: colors.text, flex: 1 },
  requiredMark: { color: '#dc2626', fontWeight: '700' },
  countPill: {
    backgroundColor: '#dbeafe',
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 999,
  },
  countPillText: { fontSize: 13, fontWeight: '700', color: '#1d4ed8' },
  muted: { fontSize: 14, color: colors.textMuted },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 },
  serviceCard: {
    width: '48.8%',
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
  serviceCardTop: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
    gap: 6,
  },
  serviceName: { flex: 1, fontSize: 15, fontWeight: '700', color: colors.text },
  serviceNameActive: { color: colors.primary },
  serviceRate: { fontSize: 14, fontWeight: '700', color: '#0f766e' },
  serviceRateActive: { color: '#1d4ed8' },
  serviceDesc: { fontSize: 13, color: colors.textMuted, lineHeight: 18 },
  dayStrip: { gap: 8 },
  dayChip: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 14,
    paddingVertical: 10,
    alignItems: 'center',
    minWidth: 78,
  },
  dayChipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipDisabled: { opacity: 0.4 },
  dayTop: { fontSize: 13, fontWeight: '600', color: colors.textMuted },
  dayBottom: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 2 },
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
  timeLabel: { fontSize: 15, fontWeight: '600', color: colors.text },
  stepper: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  stepBtn: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: '#f1f5f9',
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: colors.border,
  },
  timeInput: {
    fontSize: 18,
    fontWeight: '800',
    color: colors.primary,
    width: 82,
    height: 44,
    textAlign: 'center',
    backgroundColor: '#f8fafc',
    borderWidth: 1.5,
    borderColor: '#cbd5e1',
    borderRadius: radius.md,
    paddingHorizontal: 6,
  },
  timeEndValue: { fontSize: 15, fontWeight: '700', color: colors.text },
  quickRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  quickChip: {
    backgroundColor: '#f8fafc',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 999,
    paddingHorizontal: 12,
    paddingVertical: 7,
  },
  quickChipActive: {
    backgroundColor: '#dbeafe',
    borderColor: colors.primary,
  },
  quickChipText: { fontSize: 14, fontWeight: '600', color: colors.text },
  quickChipTextActive: { color: colors.primary, fontWeight: '700' },
  divider: { height: 1, backgroundColor: colors.border },
  priceCard: {
    backgroundColor: '#f0fdf4',
    borderColor: '#bbf7d0',
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 8,
  },
  priceRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  priceLabel: { fontSize: 14, color: '#166534', fontWeight: '600' },
  priceValue: { fontSize: 14, color: '#166534', fontWeight: '700' },
  priceSubList: { fontSize: 13, color: '#15803d', lineHeight: 19 },
  priceTotalLabel: { fontSize: 16, fontWeight: '800', color: '#14532d' },
  priceTotalValue: { fontSize: 20, fontWeight: '800', color: '#15803d' },
  textarea: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    fontSize: 15,
    color: colors.text,
    minHeight: 88,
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
  errorBannerText: { fontSize: 14, color: '#991b1b', fontWeight: '600', lineHeight: 20 },
  suggestBtn: {
    alignSelf: 'flex-start',
    backgroundColor: '#991b1b',
    borderRadius: radius.sm,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  suggestBtnText: { color: '#fff', fontSize: 13, fontWeight: '700' },
})

import { Ionicons } from '@expo/vector-icons'
import { useNavigation, useRoute, type NavigationProp, type RouteProp } from '@react-navigation/native'
import { type ComponentRef, useEffect, useRef, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native'
import { bookAppointment, fetchBookingDoctors, fetchSlots, fetchSpecialties } from '../api/common/appointments'
import { ApiError } from '../api/client'
import { useAuth } from '../auth/auth-context'
import { Avatar } from '../components/Avatar'
import { Card } from '../components/Card'
import { datePart, dayMonth, dayOfMonth, isoWeekday, monthOf, timePart } from '../components/dates'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'
import type { MessageKey } from '../i18n/vi'
import type { AppointmentRoutes } from '../navigation/routes'
import type { Appointment, BookablePatient, BookingDoctor, DaySlots } from '../types/appointment'
import { useBookablePatients } from '../components/useBookablePatients'

/** Days of slots asked for: the whole booking window (14 days, today included). */
const WINDOW_DAYS = 14
const REASON_MAX = 500
/** Quick choices for the reason, so the elderly user does not have to type. */
const REASON_CHIPS: MessageKey[] = [
  'booking.reason.general',
  'booking.reason.recheck',
  'booking.reason.headache',
  'booking.reason.bloodPressure',
  'booking.reason.chest',
  'booking.reason.sugar',
]

type Step = 1 | 2 | 3 | 4
type Method = 'specialty' | 'doctor'

interface Loaded<T> {
  key: string
  data: T
  error: string | null
}

const codeOf = (e: unknown) => (e instanceof ApiError ? e.code : 'UNKNOWN')

/**
 * UC-10 Book Medical Appointment (mock-ups ND_DatLichKham and NN_DatLichKham), in four steps:
 * 1 who is examined, 2 how to find the doctor (by specialty: doctors free soonest first; or by doctor),
 * 3 day and time, 4 reason for the visit and confirmation. The system confirms the booking at once.
 * Rules shown before the user picks: a slot today must start at least 1 hour from now, one appointment per day,
 * at most two upcoming.
 */
export function BookAppointmentScreen() {
  const { t } = useI18n()
  const { user } = useAuth()
  const navigation = useNavigation<NavigationProp<AppointmentRoutes>>()
  const route = useRoute<RouteProp<AppointmentRoutes, 'BookAppointment'>>()
  const people = useBookablePatients(route.params?.patientId)

  const [step, setStep] = useState<Step>(1)
  const [method, setMethod] = useState<Method | null>(null)
  const [specialty, setSpecialty] = useState<string | null>(null)
  const [doctor, setDoctor] = useState<BookingDoctor | null>(null)
  const [date, setDate] = useState<string | null>(null)
  const [start, setStart] = useState<string | null>(null)
  const [reason, setReason] = useState('')
  const [doctorQuery, setDoctorQuery] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)
  const [booked, setBooked] = useState<Appointment | null>(null)
  const [attempt, setAttempt] = useState(0)
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null)

  const [specialties, setSpecialties] = useState<Loaded<string[]> | null>(null)
  const [doctors, setDoctors] = useState<Loaded<BookingDoctor[]> | null>(null)
  const [slots, setSlots] = useState<Loaded<DaySlots[]> | null>(null)

  // Each step starts at the top of the screen.
  useEffect(() => {
    scrollRef.current?.scrollTo({ y: 0, animated: false })
  }, [step])

  // Specialties, once the user chose "by specialty".
  useEffect(() => {
    if (method !== 'specialty') return
    let cancelled = false
    const key = `s|${attempt}`
    fetchSpecialties()
      .then((data) => !cancelled && setSpecialties({ key, data, error: null }))
      .catch((e: unknown) => !cancelled && setSpecialties({ key, data: [], error: codeOf(e) }))
    return () => {
      cancelled = true
    }
  }, [method, attempt])

  // Doctors: all of them ("by doctor") or those of the chosen specialty, free soonest first.
  // The earliest slot of each doctor skips the days the selected patient already has an appointment.
  const patientId = people.selected?.patientId ?? null
  const doctorsKey =
    patientId === null
      ? null
      : method === 'doctor'
        ? `all|${patientId}|${attempt}`
        : specialty
          ? `${specialty}|${patientId}|${attempt}`
          : null
  useEffect(() => {
    if (!doctorsKey || patientId === null) return
    let cancelled = false
    fetchBookingDoctors(patientId, method === 'specialty' ? (specialty ?? undefined) : undefined)
      .then((data) => !cancelled && setDoctors({ key: doctorsKey, data, error: null }))
      .catch((e: unknown) => !cancelled && setDoctors({ key: doctorsKey, data: [], error: codeOf(e) }))
    return () => {
      cancelled = true
    }
  }, [doctorsKey, method, patientId, specialty])

  // Slots of the chosen doctor for the whole booking window.
  const slotsKey = doctor ? `${doctor.doctorId}|${attempt}` : null
  useEffect(() => {
    if (!doctor || !slotsKey) return
    let cancelled = false
    fetchSlots(doctor.doctorId, WINDOW_DAYS)
      .then((data) => !cancelled && setSlots({ key: slotsKey, data, error: null }))
      .catch((e: unknown) => !cancelled && setSlots({ key: slotsKey, data: [], error: codeOf(e) }))
    return () => {
      cancelled = true
    }
  }, [doctor, slotsKey])

  if (people.loading) return <LoadingView />
  if (people.error) {
    return (
      <View style={styles.padded}>
        <ErrorBox code={people.error} onRetry={people.reload} />
      </View>
    )
  }
  if (!people.selected) {
    return (
      <View style={styles.padded}>
        <Text style={styles.muted}>{t('appointment.noPatient')}</Text>
      </View>
    )
  }
  const patient = people.selected
  const isFamily = user?.role === 'FAMILY_MEMBER'

  if (booked) {
    return (
      <Success
        appointment={booked}
        patientName={isFamily ? patient.fullName : null}
        onDone={() => navigation.goBack()}
      />
    )
  }

  const atLimit = patient.upcomingCount >= patient.maxUpcoming
  const specialtyList = specialties?.key === `s|${attempt}` ? specialties : null
  const doctorList = doctors?.key === doctorsKey ? doctors : null
  // Search by doctor name, accents and case ignored ("ha" finds "Hà"). The chosen doctor stays visible.
  const needle = foldText(doctorQuery.trim())
  const shownDoctors = (doctorList?.data ?? []).filter(
    (d) => needle === '' || foldText(d.fullName).includes(needle) || d.doctorId === doctor?.doctorId,
  )
  const slotList = slots?.key === slotsKey ? slots : null

  // Days the patient can still use: with a free slot and no other appointment of the patient that day.
  const openDays = (slotList?.data ?? []).filter(
    (d) => d.slots.some((s) => s.available) && !patient.bookedDates.includes(d.date), //some se tra ve true neu 1 dieu kien dung
  )
  const chosenDay = openDays.find((d) => d.date === date) ?? openDays[0] ?? null
  const daySlots = chosenDay?.slots ?? []
  const chosenStart = start && daySlots.some((s) => s.start === start && s.available) ? start : null

  const canNext =
    step === 1 ? !atLimit : step === 2 ? doctor !== null : step === 3 ? chosenStart !== null : !submitting

  const resetFrom = (from: 'method' | 'specialty' | 'doctor') => {
    if (from === 'method') setSpecialty(null)
    if (from !== 'doctor') setDoctorQuery('')
    if (from !== 'doctor') setDoctor(null)
    setDate(null)
    setStart(null)
    setSubmitError(null)
  }

  const submit = async () => {
    if (!doctor || !chosenStart) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      const appointment = await bookAppointment({
        patientId: patient.patientId,
        doctorId: doctor.doctorId,
        start: chosenStart,
        reason: reason.trim() || undefined,
      })
      setBooked(appointment)
    } catch (e) {
      const code = codeOf(e)
      setSubmitError(code)
      if (code === 'SLOT_NOT_AVAILABLE') {
        // Someone took the slot meanwhile: back to the time step with fresh slots.
        setStart(null)
        setAttempt((n) => n + 1)
        setStep(3)
      } else if (code === 'PATIENT_DAY_LIMIT' || code === 'PATIENT_UPCOMING_LIMIT') {
        people.reload()
      }
    } finally {
      setSubmitting(false)
    }
  }

  const next = () => {
    if (!canNext) return
    if (step === 4) {
      void submit()
      return
    }
    setStep((s) => (s + 1) as Step)
  }

  const addChip = (key: MessageKey) => {
    const text = t(key)
    if (reason.includes(text)) return
    const joined = reason.trim() ? `${reason.trim()}, ${text}` : text
    setReason(joined.slice(0, REASON_MAX))
  }

  return (
    <View style={styles.screen}>
      <ScrollView ref={scrollRef} contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Steps current={step} />

        {step === 1 && (
          <Card title={t('booking.step1Title')}>
            <View style={styles.list}>
              {people.patients.map((p) => (
                <PatientOption
                  key={p.patientId}
                  patient={p}
                  self={!isFamily}
                  active={p.patientId === patient.patientId}
                  onPress={() => {
                    people.select(p.patientId)
                    resetFrom('method')
                    setMethod(null)
                  }}
                />
              ))}
            </View>
            {atLimit && <Text style={styles.warn}>{t('booking.limitReached')}</Text>}
          </Card>
        )}

        {step === 2 && (
          <>
            <Card title={t('booking.step2Title')}>
              <View style={styles.list}>
                <MethodOption
                  icon="medkit-outline"
                  title={t('booking.bySpecialty')}
                  hint={t('booking.bySpecialtyHint')}
                  active={method === 'specialty'}
                  onPress={() => {
                    setMethod('specialty')
                    resetFrom('method')
                  }}
                />
                <MethodOption
                  icon="person-outline"
                  title={t('booking.byDoctor')}
                  hint={t('booking.byDoctorHint')}
                  active={method === 'doctor'}
                  onPress={() => {
                    setMethod('doctor')
                    resetFrom('method')
                  }}
                />
              </View>
            </Card>

            {method === 'specialty' && (
              <Card title={t('booking.specialty')}>
                {!specialtyList ? (
                  <Text style={styles.muted}>{t('common.loading')}</Text>
                ) : specialtyList.error ? (
                  <ErrorBox code={specialtyList.error} onRetry={() => setAttempt((n) => n + 1)} />
                ) : (
                  <View style={styles.chips}>
                    {specialtyList.data.map((s) => (
                      <Chip
                        key={s}
                        label={s}
                        active={s === specialty}
                        onPress={() => {
                          setSpecialty(s)
                          resetFrom('specialty')
                        }}
                      />
                    ))}
                  </View>
                )}
              </Card>
            )}

            {doctorsKey && (
              <Card title={method === 'specialty' ? t('booking.doctorsSoonest') : t('booking.doctor')}>
                {!doctorList ? (
                  <Text style={styles.muted}>{t('common.loading')}</Text>
                ) : doctorList.error ? (
                  <ErrorBox code={doctorList.error} onRetry={() => setAttempt((n) => n + 1)} />
                ) : doctorList.data.length === 0 ? (
                  <Text style={styles.muted}>{t('booking.noDoctors')}</Text>
                ) : (
                  <View style={styles.list}>
                    <View style={styles.search}>
                      <Ionicons name="search-outline" size={18} color={colors.textMuted} />
                      <TextInput
                        value={doctorQuery}
                        onChangeText={setDoctorQuery}
                        placeholder={t('booking.searchDoctor')}
                        placeholderTextColor={colors.disabledText}
                        autoCorrect={false}
                        style={styles.searchInput}
                        accessibilityLabel={t('booking.searchDoctor')}
                      />
                      {doctorQuery !== '' && (
                        <Pressable
                          onPress={() => setDoctorQuery('')}
                          hitSlop={8}
                          accessibilityRole="button"
                          accessibilityLabel={t('booking.searchClear')}
                        >
                          <Ionicons name="close-circle" size={18} color={colors.textMuted} />
                        </Pressable>
                      )}
                    </View>
                    {shownDoctors.length === 0 && (
                      <Text style={styles.muted}>{t('booking.noDoctorMatch')}</Text>
                    )}
                    {shownDoctors.map((d) => (
                      <DoctorOption
                        key={d.doctorId}
                        doctor={d}
                        active={d.doctorId === doctor?.doctorId}
                        onPress={() => {
                          setDoctor(d)
                          resetFrom('doctor')
                        }}
                      />
                    ))}
                  </View>
                )}
              </Card>
            )}
          </>
        )}

        {step === 3 && doctor && (
          <Card>
            <Text style={styles.cardTitle}>{t('booking.step3Title')}</Text>
            <View style={styles.place}>
              <Ionicons name="location-outline" size={16} color={colors.primary} />
              <Text style={styles.placeText}>
                {t('appointment.room')} {doctor.room} · BS. {doctor.fullName}
              </Text>
            </View>
            {!slotList ? (
              <Text style={styles.muted}>{t('common.loading')}</Text>
            ) : slotList.error ? (
              <ErrorBox code={slotList.error} onRetry={() => setAttempt((n) => n + 1)} />
            ) : openDays.length === 0 ? (
              <Text style={styles.muted}>{t('booking.noOpenDays')}</Text>
            ) : (
              <>
                <Text style={styles.subTitle}>
                  {t('booking.date')}
                  {chosenDay ? ` · ${t('booking.month')} ${monthOf(chosenDay.date)}/${chosenDay.date.slice(0, 4)}` : ''}
                </Text>
                <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip}>
                  {openDays.map((d) => {
                    const active = d.date === chosenDay?.date
                    return (
                      <Pressable
                        key={d.date}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        onPress={() => {
                          setDate(d.date)
                          setStart(null)
                        }}
                        style={[styles.day, active && styles.dayActive]}
                      >
                        <Text style={[styles.dayWeek, active && styles.textOnPrimary]}>
                          {t(`weekday.short.${isoWeekday(d.date)}`)}
                        </Text>
                        <Text style={[styles.dayNumber, active && styles.textOnPrimary]}>{dayOfMonth(d.date)}</Text>
                      </Pressable>
                    )
                  })}
                </ScrollView>
                <SlotGroup
                  title={t('booking.morning')}
                  icon="sunny-outline"
                  slots={daySlots.filter((s) => Number(timePart(s.start).slice(0, 2)) < 12)}
                  chosen={chosenStart}
                  onChoose={(s) => {
                    setStart(s)
                    setSubmitError(null)
                  }}
                />
                <SlotGroup
                  title={t('booking.afternoon')}
                  icon="partly-sunny-outline"
                  slots={daySlots.filter((s) => Number(timePart(s.start).slice(0, 2)) >= 12)}
                  chosen={chosenStart}
                  onChoose={(s) => {
                    setStart(s)
                    setSubmitError(null)
                  }}
                />
                <Text style={styles.note}>{t('booking.slotsNote')}</Text>
              </>
            )}
          </Card>
        )}

        {step === 4 && (
          <Card title={t('booking.step4Title')}>
            <Text style={styles.muted}>{t('booking.reasonHint')}</Text>
            <View style={[styles.chips, styles.chipsSpaced]}>
              {REASON_CHIPS.map((key) => (
                <Chip key={key} label={t(key)} active={reason.includes(t(key))} onPress={() => addChip(key)} />
              ))}
            </View>
            <TextInput
              value={reason}
              onChangeText={(text) => setReason(text.slice(0, REASON_MAX))}
              placeholder={t('booking.reasonPlaceholder')}
              placeholderTextColor={colors.disabledText}
              multiline
              maxLength={REASON_MAX}
              style={styles.reasonInput}
              accessibilityLabel={t('booking.step4Title')}
            />
            <Text style={styles.counter}>
              {reason.length}/{REASON_MAX}
            </Text>
          </Card>
        )}

        <Card title={t('booking.summary')}>
          <SummaryRow label={t('booking.patient')} value={patient.fullName} />
          {method === 'specialty' && specialty && <SummaryRow label={t('booking.specialty')} value={specialty} />}
          <SummaryRow label={t('booking.doctor')} value={doctor ? `BS. ${doctor.fullName}` : '—'} />
          <SummaryRow label={t('appointment.room')} value={doctor?.room ?? '—'} />
          <SummaryRow
            label={t('booking.time')}
            value={
              chosenStart
                ? `${t(`weekday.long.${isoWeekday(datePart(chosenStart))}`)}, ${dayMonth(datePart(chosenStart))} · ${timePart(chosenStart)}`
                : '—'
            }
          />
        </Card>

        {step >= 3 && <Notes />}
        {submitError && <ErrorBox code={submitError} />}
      </ScrollView>

      <View style={styles.footer}>
        {step > 1 && (
          <Pressable
            accessibilityRole="button"
            onPress={() => setStep((s) => (s - 1) as Step)}
            style={styles.backButton}
            disabled={submitting}
          >
            <Ionicons name="chevron-back" size={18} color={colors.primary} />
            <Text style={styles.backText}>{t('booking.back')}</Text>
          </Pressable>
        )}
        <PrimaryButton
          style={styles.flex}
          label={
            step === 4
              ? submitting
                ? t('booking.submitting')
                : t('booking.confirm')
              : canNext
                ? t('booking.next')
                : t(step === 1 ? 'booking.limitShort' : step === 2 ? 'booking.chooseDoctor' : 'booking.chooseSlot')
          }
          onPress={next}
          disabled={!canNext}
          busy={submitting}
        />
      </View>
    </View>
  )
}

function PatientOption({
  patient,
  self,
  active,
  onPress,
}: {
  patient: BookablePatient
  self: boolean
  active: boolean
  onPress: () => void
}) {
  const { t } = useI18n()
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={[styles.option, active && styles.optionActive]}
    >
      <Avatar name={patient.fullName} size={40} />
      <View style={styles.flex}>
        <View style={styles.nameRow}>
          <Text style={styles.optionTitle}>{patient.fullName}</Text>
          <Text style={styles.badge}>{self ? t('booking.self') : t('booking.relative')}</Text>
        </View>
        <Text style={styles.muted}>
          {t('booking.upcomingCount')} {patient.upcomingCount}/{patient.maxUpcoming}
        </Text>
      </View>
      <Ionicons
        name={active ? 'checkmark-circle' : 'ellipse-outline'}
        size={24}
        color={active ? colors.primary : colors.border}
      />
    </Pressable>
  )
}

function MethodOption({
  icon,
  title,
  hint,
  active,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap
  title: string
  hint: string
  active: boolean
  onPress: () => void
}) {
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={[styles.option, active && styles.optionActive]}
    >
      <View style={styles.iconBox}>
        <Ionicons name={icon} size={20} color={colors.primary} />
      </View>
      <View style={styles.flex}>
        <Text style={styles.optionTitle}>{title}</Text>
        <Text style={styles.muted}>{hint}</Text>
      </View>
      <Ionicons
        name={active ? 'radio-button-on' : 'radio-button-off'}
        size={22}
        color={active ? colors.primary : colors.border}
      />
    </Pressable>
  )
}

function DoctorOption({ doctor, active, onPress }: { doctor: BookingDoctor; active: boolean; onPress: () => void }) {
  const { t } = useI18n()
  const next = doctor.nextFreeSlot
  return (
    <Pressable
      accessibilityRole="radio"
      accessibilityState={{ checked: active }}
      onPress={onPress}
      style={[styles.option, active && styles.optionActive]}
    >
      <Avatar name={doctor.fullName} size={40} />
      <View style={styles.flex}>
        <Text style={styles.optionTitle}>BS. {doctor.fullName}</Text>
        <Text style={styles.muted}>
          {doctor.specialty} · {t('appointment.room')} {doctor.room}
        </Text>
        <Text style={next ? styles.soonest : styles.muted}>
          {next
            ? `${t('booking.soonest')} ${t(`weekday.short.${isoWeekday(datePart(next))}`)}, ${dayMonth(datePart(next))} · ${timePart(next)}`
            : t('booking.noFreeSlot')}
        </Text>
      </View>
      <Ionicons
        name={active ? 'checkmark-circle' : 'ellipse-outline'}
        size={24}
        color={active ? colors.primary : colors.border}
      />
    </Pressable>
  )
}

function Chip({ label, active, onPress }: { label: string; active: boolean; onPress: () => void }) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.chip, active && styles.chipActive]}
    >
      <Text style={[styles.chipText, active && styles.textOnPrimary]}>{label}</Text>
    </Pressable>
  )
}

function SlotGroup({
  title,
  icon,
  slots,
  chosen,
  onChoose,
}: {
  title: string
  icon: keyof typeof Ionicons.glyphMap
  slots: DaySlots['slots']
  chosen: string | null
  onChoose: (start: string) => void
}) {
  if (slots.length === 0) return null
  return (
    <>
      <View style={styles.groupTitle}>
        <Ionicons name={icon} size={16} color={colors.textMuted} />
        <Text style={styles.groupText}>{title}</Text>
      </View>
      <View style={styles.slotGrid}>
        {slots.map((s) => {
          const active = s.start === chosen
          return (
            <Pressable
              key={s.start}
              accessibilityRole="button"
              accessibilityState={{ selected: active, disabled: !s.available }}
              disabled={!s.available}
              onPress={() => onChoose(s.start)}
              style={[styles.slot, active && styles.slotActive, !s.available && styles.slotTaken]}
            >
              <Text style={[styles.slotText, active && styles.textOnPrimary, !s.available && styles.slotTakenText]}>
                {timePart(s.start)}
              </Text>
            </Pressable>
          )
        })}
      </View>
    </>
  )
}

function SummaryRow({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.summaryRow}>
      <Text style={styles.muted}>{label}</Text>
      <Text style={styles.summaryValue}>{value}</Text>
    </View>
  )
}

/** "Important notes" box: what to bring, when to arrive, the cancellation and booking rules. */
function Notes() {
  const { t } = useI18n()
  const lines: MessageKey[] = ['booking.note.arrive', 'booking.note.bring', 'booking.note.cancel', 'booking.note.limit']
  return (
    <View style={styles.notes}>
      <View style={styles.groupTitle}>
        <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
        <Text style={styles.notesTitle}>{t('booking.note.title')}</Text>
      </View>
      {lines.map((key) => (
        <Text key={key} style={styles.noteLine}>
          • {t(key)}
        </Text>
      ))}
    </View>
  )
}

/** Shown after a successful booking: the appointment and the notes, then back to the list. */
function Success({
  appointment,
  patientName,
  onDone,
}: {
  appointment: Appointment
  patientName: string | null
  onDone: () => void
}) {
  const { t } = useI18n()
  const date = datePart(appointment.start)
  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <View style={styles.successHead}>
        <Ionicons name="checkmark-circle" size={56} color={colors.success} />
        <Text style={styles.successTitle}>{t('booking.success')}</Text>
        <Text style={styles.muted}>{t('booking.successHint')}</Text>
      </View>
      <Card>
        {patientName && <SummaryRow label={t('booking.patient')} value={patientName} />}
        <SummaryRow label={t('booking.doctor')} value={`BS. ${appointment.doctorName}`} />
        <SummaryRow label={t('appointment.room')} value={appointment.room} />
        <SummaryRow
          label={t('booking.time')}
          value={`${t(`weekday.long.${isoWeekday(date)}`)}, ${dayMonth(date)} · ${timePart(appointment.start)}`}
        />
        {appointment.reason && <SummaryRow label={t('booking.reasonLabel')} value={appointment.reason} />}
      </Card>
      <Notes />
      <PrimaryButton label={t('booking.done')} onPress={onDone} />
    </ScrollView>
  )
}

/** Progress bar: 1 Who · 2 How · 3 Time · 4 Confirm. */
function Steps({ current }: { current: Step }) {
  const { t } = useI18n()
  const labels = [t('booking.stepPatient'), t('booking.stepMethod'), t('booking.stepTime'), t('booking.stepConfirm')]
  return (
    <View style={styles.steps}>
      {labels.map((label, index) => {
        const number = index + 1
        const done = number < current
        const active = number === current
        return (
          <View key={label} style={styles.step}>
            <View style={[styles.stepCircle, (done || active) && styles.stepCircleOn]}>
              {done ? (
                <Ionicons name="checkmark" size={14} color={colors.textOnPrimary} />
              ) : (
                <Text style={[styles.stepNumber, active && styles.textOnPrimary]}>{number}</Text>
              )}
            </View>
            <Text style={[styles.stepLabel, active && styles.stepLabelActive]}>{label}</Text>
          </View>
        )
      })}
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 24 },
  padded: { flex: 1, padding: 16, backgroundColor: colors.background },
  flex: { flex: 1 },
  muted: { color: colors.textMuted, fontSize: 13 },
  warn: { color: colors.danger, fontSize: 13, marginTop: 12, lineHeight: 18 },
  list: { gap: 8 },
  search: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    paddingHorizontal: 12,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    backgroundColor: colors.card,
  },
  searchInput: { flex: 1, paddingVertical: 10, fontSize: 15, color: colors.text },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 8 },
  subTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 12, marginBottom: 8 },
  textOnPrimary: { color: colors.textOnPrimary },

  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  optionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  nameRow: { flexDirection: 'row', alignItems: 'center', gap: 8, flexWrap: 'wrap' },
  badge: {
    fontSize: 11,
    fontWeight: '700',
    color: colors.primary,
    backgroundColor: colors.primarySoft,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.sm,
    overflow: 'hidden',
  },
  iconBox: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  soonest: { color: colors.success, fontSize: 13, fontWeight: '600', marginTop: 2 },

  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  chipsSpaced: { marginTop: 10, marginBottom: 10 },
  chip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { fontSize: 14, color: colors.text },

  place: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    padding: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
  },
  placeText: { fontSize: 13, color: colors.text, fontWeight: '600', flexShrink: 1 },

  dayStrip: { gap: 8 },
  day: {
    width: 52,
    paddingVertical: 8,
    alignItems: 'center',
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  dayActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  dayWeek: { fontSize: 12, color: colors.textMuted },
  dayNumber: { fontSize: 18, fontWeight: '800', color: colors.text },

  groupTitle: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 14, marginBottom: 8 },
  groupText: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  slot: {
    width: '31%',
    paddingVertical: 10,
    alignItems: 'center',
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.card,
  },
  slotActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  slotTaken: { backgroundColor: colors.disabled, borderColor: colors.disabled },
  slotText: { fontSize: 15, fontWeight: '600', color: colors.text },
  slotTakenText: { color: colors.disabledText, textDecorationLine: 'line-through' },
  note: { fontSize: 12, color: colors.textMuted, marginTop: 10, lineHeight: 17 },

  reasonInput: {
    minHeight: 96,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    fontSize: 15,
    color: colors.text,
    textAlignVertical: 'top',
    backgroundColor: colors.card,
  },
  counter: { alignSelf: 'flex-end', fontSize: 12, color: colors.textMuted, marginTop: 4 },

  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, gap: 12 },
  summaryValue: { fontSize: 14, fontWeight: '700', color: colors.text, flexShrink: 1, textAlign: 'right' },

  notes: { padding: 14, borderRadius: radius.md, backgroundColor: colors.card, borderWidth: 1, borderColor: colors.border },
  notesTitle: { fontSize: 14, fontWeight: '700', color: colors.text },
  noteLine: { fontSize: 13, color: colors.textMuted, lineHeight: 19, marginTop: 2 },

  footer: {
    flexDirection: 'row',
    gap: 10,
    padding: 12,
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  backButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  backText: { color: colors.primary, fontSize: 15, fontWeight: '600' },

  successHead: { alignItems: 'center', gap: 6, paddingVertical: 12 },
  successTitle: { fontSize: 20, fontWeight: '800', color: colors.text },

  steps: { flexDirection: 'row', justifyContent: 'space-around' },
  step: { alignItems: 'center', gap: 4, flex: 1 },
  stepCircle: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.disabled,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stepCircleOn: { backgroundColor: colors.primary },
  stepNumber: { fontSize: 13, fontWeight: '700', color: colors.textMuted },
  stepLabel: { fontSize: 11, color: colors.textMuted, textAlign: 'center' },
  stepLabelActive: { color: colors.text, fontWeight: '700' },
})

/** Lower case without Vietnamese accents, for searching names ("Hà" and "ha" match). */
function foldText(value: string): string {
  return value.normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/đ/g, 'd').replace(/Đ/g, 'd').toLowerCase()
}

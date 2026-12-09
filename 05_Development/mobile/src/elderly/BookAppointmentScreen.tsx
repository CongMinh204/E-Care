import { Ionicons } from '@expo/vector-icons'
import { useNavigation, useRoute, type NavigationProp, type RouteProp } from '@react-navigation/native'
import { useEffect, useState } from 'react'
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native'
import { bookAppointment, fetchBookingDoctors, fetchSlots } from '../api/common/appointments'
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
import type { AppointmentRoutes } from '../navigation/routes'
import type { BookingDoctor, DaySlots } from '../types/appointment'
import { PatientSwitcher } from '../components/PatientSwitcher'
import { useBookablePatients } from '../components/useBookablePatients'

/** How many days ahead the date strip shows. */
const DAYS_AHEAD = 7

interface DoctorsLoaded {
  doctors: BookingDoctor[]
  error: string | null
}

interface SlotsLoaded {
  key: string
  days: DaySlots[]
  error: string | null
}

/**
 * UC-10 Book Medical Appointment (mock-ups ND_DatLichKham and NN_DatLichKham).
 * Choose a doctor, a day and a free slot, then confirm; the system confirms the booking at once.
 */
export function BookAppointmentScreen() {
  const { t } = useI18n()
  const { user } = useAuth()
  const navigation = useNavigation<NavigationProp<AppointmentRoutes>>()
  const route = useRoute<RouteProp<AppointmentRoutes, 'BookAppointment'>>()
  const people = useBookablePatients(route.params?.patientId)

  const [doctorsLoaded, setDoctorsLoaded] = useState<DoctorsLoaded | null>(null)
  const [doctorsAttempt, setDoctorsAttempt] = useState(0)
  const [chosenDoctorId, setChosenDoctorId] = useState<number | null>(null)
  const [slotsLoaded, setSlotsLoaded] = useState<SlotsLoaded | null>(null)
  const [slotsAttempt, setSlotsAttempt] = useState(0)
  const [chosenDate, setChosenDate] = useState<string | null>(null)
  const [chosenStart, setChosenStart] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  useEffect(() => {
    let cancelled = false
    fetchBookingDoctors()
      .then((doctors) => !cancelled && setDoctorsLoaded({ doctors, error: null }))
      .catch((e: unknown) => {
        if (!cancelled) setDoctorsLoaded({ doctors: [], error: e instanceof ApiError ? e.code : 'UNKNOWN' })
      })
    return () => {
      cancelled = true
    }
  }, [doctorsAttempt])

  const doctors = doctorsLoaded?.doctors ?? []
  const doctor = doctors.find((d) => d.doctorId === chosenDoctorId) ?? doctors[0] ?? null
  const slotsKey = doctor ? `${doctor.doctorId}|${slotsAttempt}` : null

  useEffect(() => {
    if (!doctor || !slotsKey) return
    let cancelled = false
    fetchSlots(doctor.doctorId, DAYS_AHEAD)
      .then((days) => !cancelled && setSlotsLoaded({ key: slotsKey, days, error: null }))
      .catch((e: unknown) => {
        if (!cancelled) setSlotsLoaded({ key: slotsKey, days: [], error: e instanceof ApiError ? e.code : 'UNKNOWN' })
      })
    return () => {
      cancelled = true
    }
  }, [doctor, slotsKey])

  if (people.loading || doctorsLoaded === null) return <LoadingView />
  if (people.error || doctorsLoaded.error) {
    return (
      <View style={styles.padded}>
        <ErrorBox
          code={people.error ?? doctorsLoaded.error ?? 'UNKNOWN'}
          onRetry={() => {
            people.reload()
            setDoctorsLoaded(null)
            setDoctorsAttempt((n) => n + 1)
          }}
        />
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

  const slots = slotsLoaded?.key === slotsKey ? slotsLoaded : null
  const days = slots?.days ?? []
  const firstOpenDay = days.find((d) => d.slots.some((s) => s.available))?.date ?? days[0]?.date ?? null
  const date = chosenDate && days.some((d) => d.date === chosenDate) ? chosenDate : firstOpenDay
  const daySlots = days.find((d) => d.date === date)?.slots ?? []
  const start = chosenStart && daySlots.some((s) => s.start === chosenStart && s.available) ? chosenStart : null
  const step = !doctor ? 1 : !start ? 2 : 3

  const chooseDoctor = (doctorId: number) => {
    setChosenDoctorId(doctorId)
    setChosenDate(null)
    setChosenStart(null)
    setSubmitError(null)
  }

  const submit = async () => {
    if (!doctor || !start) return
    setSubmitting(true)
    setSubmitError(null)
    try {
      await bookAppointment({ patientId: patient.patientId, doctorId: doctor.doctorId, start })
      // Back to the appointment list, which reloads and shows the new appointment.
      navigation.goBack()
    } catch (e) {
      const code = e instanceof ApiError ? e.code : 'UNKNOWN'
      setSubmitError(code)
      setSubmitting(false)
      if (code === 'SLOT_NOT_AVAILABLE') {
        setChosenStart(null)
        setSlotsAttempt((n) => n + 1)
      }
    }
  }

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {user?.role === 'FAMILY_MEMBER' && (
        <PatientSwitcher patients={people.patients} selected={patient} onSelect={people.select} />
      )}

      <Steps current={step} />

      <Card title={t('booking.doctor')}>
        {doctors.length === 0 ? (
          <Text style={styles.muted}>{t('booking.noDoctors')}</Text>
        ) : (
          <View style={styles.list}>
            {doctors.map((d) => {
              const active = d.doctorId === doctor?.doctorId
              return (
                <Pressable
                  key={d.doctorId}
                  accessibilityRole="radio"
                  accessibilityState={{ checked: active }}
                  onPress={() => chooseDoctor(d.doctorId)}
                  style={[styles.doctor, active && styles.doctorActive]}
                >
                  <Avatar name={d.fullName} size={40} />
                  <View style={styles.flex}>
                    <Text style={styles.doctorName}>BS. {d.fullName}</Text>
                    <Text style={styles.muted}>{d.specialty}</Text>
                  </View>
                  <Ionicons
                    name={active ? 'checkmark-circle' : 'ellipse-outline'}
                    size={24}
                    color={active ? colors.primary : colors.border}
                  />
                </Pressable>
              )
            })}
          </View>
        )}
      </Card>

      {doctor && (
        <Card>
          <Text style={styles.cardTitle}>
            {t('booking.date')}
            {date ? ` · ${t('booking.month')} ${monthOf(date)}/${date.slice(0, 4)}` : ''}
          </Text>
          {!slots ? (
            <Text style={styles.muted}>{t('common.loading')}</Text>
          ) : slots.error ? (
            <ErrorBox code={slots.error} onRetry={() => setSlotsAttempt((n) => n + 1)} />
          ) : (
            <>
              <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.dayStrip}>
                {days.map((d) => {
                  const active = d.date === date
                  const open = d.slots.some((s) => s.available)
                  return (
                    <Pressable
                      key={d.date}
                      accessibilityRole="button"
                      accessibilityState={{ selected: active }}
                      onPress={() => {
                        setChosenDate(d.date)
                        setChosenStart(null)
                      }}
                      style={[styles.day, active && styles.dayActive, !open && !active && styles.dayClosed]}
                    >
                      <Text style={[styles.dayWeek, active && styles.textOnPrimary]}>
                        {t(`weekday.short.${isoWeekday(d.date)}`)}
                      </Text>
                      <Text style={[styles.dayNumber, active && styles.textOnPrimary]}>{dayOfMonth(d.date)}</Text>
                    </Pressable>
                  )
                })}
              </ScrollView>

              <Text style={styles.subTitle}>{t('booking.slots')}</Text>
              {daySlots.length === 0 ? (
                <Text style={styles.muted}>{t('booking.noSlots')}</Text>
              ) : (
                <View style={styles.slotGrid}>
                  {daySlots.map((s) => {
                    const active = s.start === start
                    return (
                      <Pressable
                        key={s.start}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active, disabled: !s.available }}
                        disabled={!s.available}
                        onPress={() => {
                          setChosenStart(s.start)
                          setSubmitError(null)
                        }}
                        style={[styles.slot, active && styles.slotActive, !s.available && styles.slotTaken]}
                      >
                        <Text
                          style={[
                            styles.slotText,
                            active && styles.textOnPrimary,
                            !s.available && styles.slotTakenText,
                          ]}
                        >
                          {timePart(s.start)}
                        </Text>
                      </Pressable>
                    )
                  })}
                </View>
              )}
              <Text style={styles.note}>{t('booking.slotsNote')}</Text>
            </>
          )}
        </Card>
      )}

      <Card title={t('booking.summary')}>
        {user?.role === 'FAMILY_MEMBER' && <SummaryRow label={t('booking.patient')} value={patient.fullName} />}
        <SummaryRow label={t('booking.doctor')} value={doctor ? `BS. ${doctor.fullName}` : '—'} />
        <SummaryRow
          label={t('booking.time')}
          value={
            start
              ? `${t(`weekday.long.${isoWeekday(datePart(start))}`)}, ${dayMonth(datePart(start))} · ${timePart(start)}`
              : '—'
          }
        />
      </Card>

      {submitError && <ErrorBox code={submitError} />}
      <PrimaryButton
        label={submitting ? t('booking.submitting') : start ? t('booking.confirm') : t('booking.chooseSlot')}
        onPress={submit}
        disabled={!start}
        busy={submitting}
      />
    </ScrollView>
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

/** "1 Choose doctor · 2 Choose time · 3 Confirm" progress bar of the mock-up. */
function Steps({ current }: { current: 1 | 2 | 3 }) {
  const { t } = useI18n()
  const labels = [t('booking.stepDoctor'), t('booking.stepTime'), t('booking.stepConfirm')]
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
  content: { padding: 16, gap: 12, paddingBottom: 32 },
  padded: { flex: 1, padding: 16, backgroundColor: colors.background },
  flex: { flex: 1 },
  muted: { color: colors.textMuted, fontSize: 13 },
  list: { gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '700', color: colors.text, marginBottom: 12 },
  subTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginTop: 16, marginBottom: 8 },
  textOnPrimary: { color: colors.textOnPrimary },

  doctor: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  doctorActive: { borderColor: colors.primary, backgroundColor: colors.primarySoft },
  doctorName: { fontSize: 15, fontWeight: '700', color: colors.text },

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
  dayClosed: { backgroundColor: colors.disabled },
  dayWeek: { fontSize: 12, color: colors.textMuted },
  dayNumber: { fontSize: 18, fontWeight: '800', color: colors.text },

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

  summaryRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4, gap: 12 },
  summaryValue: { fontSize: 14, fontWeight: '700', color: colors.text, flexShrink: 1, textAlign: 'right' },

  steps: { flexDirection: 'row', justifyContent: 'space-around' },
  step: { alignItems: 'center', gap: 4 },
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
  stepLabel: { fontSize: 12, color: colors.textMuted },
  stepLabelActive: { color: colors.text, fontWeight: '700' },
})

import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, View } from 'react-native'
import { Avatar } from '../components/Avatar'
import { ageFrom } from '../components/dates'
import { colors, radius } from '../components/theme'
import { useI18n } from '../i18n/context'
import type { BookablePatient } from '../types/appointment'

interface PatientSwitcherProps {
  patients: BookablePatient[]
  selected: BookablePatient
  onSelect: (patientId: number) => void
}

/** Family member's card "who is this for" at the top of the appointment screens; opens a list when tapped. */
export function PatientSwitcher({ patients, selected, onSelect }: PatientSwitcherProps) {
  const { t } = useI18n()
  const [open, setOpen] = useState(false)
  const canSwitch = patients.length > 1

  return (
    <View style={styles.wrapper}>
      <Pressable
        accessibilityRole="button"
        disabled={!canSwitch}
        onPress={() => setOpen((v) => !v)}
        style={styles.card}
      >
        <Avatar name={selected.fullName} size={36} />
        <View style={styles.info}>
          <Text style={styles.name}>{selected.fullName}</Text>
          <Text style={styles.meta}>
            {ageFrom(selected.dateOfBirth)} {t('common.yearsOld')} · {t('appointment.following')}
          </Text>
        </View>
        {canSwitch && <Ionicons name={open ? 'chevron-up' : 'chevron-down'} size={18} color={colors.textMuted} />}
      </Pressable>
      {open &&
        patients
          .filter((p) => p.patientId !== selected.patientId)
          .map((p) => (
            <Pressable
              key={p.patientId}
              accessibilityRole="button"
              style={styles.option}
              onPress={() => {
                onSelect(p.patientId)
                setOpen(false)
              }}
            >
              <Avatar name={p.fullName} size={28} />
              <Text style={styles.optionName}>{p.fullName}</Text>
            </Pressable>
          ))}
    </View>
  )
}

const styles = StyleSheet.create({
  wrapper: { gap: 6 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 12,
  },
  info: { flex: 1 },
  name: { fontSize: 15, fontWeight: '700', color: colors.text },
  meta: { fontSize: 13, color: colors.textMuted },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.card,
    borderRadius: radius.md,
    padding: 10,
    borderWidth: 1,
    borderColor: colors.border,
  },
  optionName: { fontSize: 14, color: colors.text },
})

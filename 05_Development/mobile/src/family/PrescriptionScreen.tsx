import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native'
import { PatientSwitcher } from '../components/PatientSwitcher'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors } from '../components/theme'
import type { useBookablePatients } from '../components/useBookablePatients'
import { PrescriptionDetails } from '../elderly/PrescriptionScreen'

export function FamilyPrescriptionScreen({ people }: { people: ReturnType<typeof useBookablePatients> }) {
  if (people.loading) return <ActivityIndicator style={styles.center} color={colors.primary} />
  if (!people.selected) {
    return (
      <View style={styles.center}>
        <Text style={styles.message}>
          {people.error ? 'Chưa tải được danh sách người thân.' : 'Bạn chưa có liên kết nào được chấp nhận.'}
        </Text>
        <PrimaryButton label="Tải lại" onPress={people.reload} />
      </View>
    )
  }

  const patientId = people.selected.patientId
  return (
    <View style={styles.screen}>
      <ScrollView style={styles.selector} contentContainerStyle={styles.options}>
        <PatientSwitcher patients={people.patients} selected={people.selected} onSelect={people.select} />
      </ScrollView>
      <PrescriptionDetails key={patientId} patientId={patientId} family />
    </View>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  selector: { flexGrow: 0, maxHeight: '45%' },
  options: { paddingHorizontal: 14, paddingTop: 14 },
  center: { flex: 1, justifyContent: 'center', padding: 20, gap: 14 },
  message: { fontSize: 16, color: colors.text },
})

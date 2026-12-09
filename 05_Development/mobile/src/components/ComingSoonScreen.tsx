import { StyleSheet, Text, View } from 'react-native'
import { useI18n } from '../i18n/context'
import { colors } from './theme'

/** Placeholder for screens that are not built yet. */
export function ComingSoonScreen() {
  const { t } = useI18n()
  return (
    <View style={styles.container}>
      <Text style={styles.text}>{t('common.comingSoon')}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  text: { color: colors.textMuted, fontSize: 15 },
})

import { ActivityIndicator, StyleSheet, Text, View } from 'react-native'
import { useI18n } from '../i18n/context'
import { colors } from './theme'

/** Full-screen spinner while data is loading. */
export function LoadingView() {
  const { t } = useI18n()
  return (
    <View style={styles.container}>
      <ActivityIndicator color={colors.primary} size="large" />
      <Text style={styles.text}>{t('common.loading')}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.background },
  text: { color: colors.textMuted },
})

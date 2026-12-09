import { Pressable, StyleSheet, Text, View } from 'react-native'
import { errorKey, useI18n } from '../i18n/context'
import { colors, radius } from './theme'

interface ErrorBoxProps {
  /** API error code, e.g. NETWORK_ERROR. */
  code: string
  onRetry?: () => void
}

/** Red message for an API error code, with an optional retry link. */
export function ErrorBox({ code, onRetry }: ErrorBoxProps) {
  const { t } = useI18n()
  return (
    <View style={styles.box}>
      <Text style={styles.text}>{t(errorKey(code))}</Text>
      {onRetry && (
        <Pressable accessibilityRole="button" onPress={onRetry}>
          <Text style={styles.retry}>{t('common.retry')}</Text>
        </Pressable>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  box: { backgroundColor: colors.dangerSoft, borderRadius: radius.md, padding: 12, gap: 6 },
  text: { color: colors.danger, fontSize: 14 },
  retry: { color: colors.primary, fontWeight: '700' },
})

import { ActivityIndicator, Pressable, StyleSheet, Text, type ViewStyle } from 'react-native'
import { colors, radius } from './theme'

interface PrimaryButtonProps {
  label: string
  onPress: () => void
  disabled?: boolean
  busy?: boolean
  style?: ViewStyle
}

/** The blue full-width button of the mock-up. */
export function PrimaryButton({ label, onPress, disabled, busy, style }: PrimaryButtonProps) {
  const inactive = disabled || busy
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      disabled={inactive}
      style={({ pressed }) => [
        styles.button,
        inactive && styles.inactive,
        pressed && !inactive && styles.pressed,
        style,
      ]}
    >
      {busy && <ActivityIndicator color={colors.textOnPrimary} style={styles.spinner} />}
      <Text style={styles.label}>{label}</Text>
    </Pressable>
  )
}

const styles = StyleSheet.create({
  button: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 14,
    paddingHorizontal: 16,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  inactive: { opacity: 0.5 },
  pressed: { backgroundColor: colors.primaryDark },
  spinner: { marginRight: 8 },
  label: { color: colors.textOnPrimary, fontSize: 16, fontWeight: '700' },
})

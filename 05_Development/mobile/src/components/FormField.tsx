import { Ionicons } from '@expo/vector-icons'
import { useState } from 'react'
import { Pressable, StyleSheet, Text, TextInput, View, type KeyboardTypeOptions } from 'react-native'
import { colors, radius } from './theme'

interface FormFieldProps {
  label: string
  value: string
  onChangeText: (value: string) => void
  placeholder?: string
  icon?: keyof typeof Ionicons.glyphMap
  keyboardType?: KeyboardTypeOptions
  maxLength?: number
  /** Shows "3/10" under the field. */
  showCounter?: boolean
  /** Password field with a show/hide button. */
  secure?: boolean
  editable?: boolean
}

/** Label + input of the registration screens (same look as the login screen). */
export function FormField(props: FormFieldProps) {
  const { label, value, onChangeText, placeholder, icon, keyboardType, maxLength, showCounter, secure, editable } = props
  const [visible, setVisible] = useState(false)

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <View style={styles.row}>
        {icon && <Ionicons name={icon} size={18} color={colors.textMuted} />}
        <TextInput
          style={styles.input}
          value={value}
          onChangeText={onChangeText}
          placeholder={placeholder ?? label}
          placeholderTextColor={colors.disabledText}
          keyboardType={keyboardType}
          maxLength={maxLength}
          secureTextEntry={secure && !visible}
          autoCapitalize={keyboardType === 'email-address' || secure ? 'none' : 'sentences'}
          autoCorrect={false}
          editable={editable}
        />
        {secure && (
          <Pressable accessibilityRole="button" onPress={() => setVisible((v) => !v)} hitSlop={8}>
            <Ionicons name={visible ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.textMuted} />
          </Pressable>
        )}
      </View>
      {showCounter && maxLength !== undefined && (
        <Text style={styles.counter}>
          {value.length}/{maxLength}
        </Text>
      )}
    </View>
  )
}

const styles = StyleSheet.create({
  wrap: { gap: 6 },
  label: { fontSize: 14, fontWeight: '600', color: colors.text, marginTop: 8 },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
  },
  input: { flex: 1, paddingVertical: 12, fontSize: 16, color: colors.text },
  counter: { alignSelf: 'flex-end', fontSize: 12, color: colors.textMuted },
})

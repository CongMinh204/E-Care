import { StyleSheet, Text, View } from 'react-native'
import { colors } from './theme'

/** Round badge with the initials of a name ("Nguyễn Thị Lan" → "NL"). */
export function Avatar({ name, size = 44 }: { name: string; size?: number }) {
  const words = name.trim().split(/\s+/)
  const first = words[0]?.[0] ?? ''
  const last = words.length > 1 ? words[words.length - 1][0] : ''
  return (
    <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
      <Text style={[styles.text, { fontSize: size * 0.36 }]}>{(first + last).toUpperCase()}</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  circle: { backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center' },
  text: { color: colors.primary, fontWeight: '700' },
})

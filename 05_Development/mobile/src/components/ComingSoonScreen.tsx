import { StyleSheet, Text, View } from 'react-native'
import { colors } from './theme'

/** Placeholder for screens that are not built yet. */
export function ComingSoonScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.text}>Màn hình đang được phát triển</Text>
    </View>
  )
}

const styles = StyleSheet.create({
  container: { flex: 1, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.background },
  text: { color: colors.textMuted, fontSize: 15 },
})

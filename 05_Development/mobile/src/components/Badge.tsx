import { Text, View } from 'react-native';
import { statusStyle } from './vitalsTheme';

export default function Badge({ status, label }: { status: string; label?: string }) {
  const s = statusStyle(status);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'flex-start',
      backgroundColor: s.bg, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 5, gap: 6 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: s.fg }} />
      <Text style={{ color: s.fg, fontWeight: '700', fontSize: 12 }}>{label ?? s.label}</Text>
    </View>
  );
}
import { Text, TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { C } from './vitalsTheme';

export default function ScreenHeader({ title, onBack }: { title: string; onBack?: () => void }) {
  return (
    <SafeAreaView edges={['top']} style={{ backgroundColor: C.card }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', padding: 16, gap: 12,
        borderBottomWidth: 1, borderColor: C.line }}>
        {onBack && (
          <TouchableOpacity onPress={onBack} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}>
            <Ionicons name="chevron-back" size={26} color={C.text} />
          </TouchableOpacity>
        )}
        <Text style={{ fontSize: 22, fontWeight: '800', color: C.text, flex: 1 }}>{title}</Text>
      </View>
    </SafeAreaView>
  );
}

import { useEffect, useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, ScrollView, Text, TextInput,
  TouchableOpacity, View } from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import { fetchCatalogSymptoms, sendSymptomReport, type SymptomSeverity } from '../api/elderly/symptomReports';
import { ApiError } from '../api/client';
import { C } from '../components/vitalsTheme';
import { errorKey, useI18n } from '../i18n/context';
import { Card } from '../components/Card';

const LEVELS: { key: SymptomSeverity; label: string }[] = [
  { key: 'MILD', label: 'Nhẹ' },
  { key: 'MODERATE', label: 'Vừa' },
  { key: 'SEVERE', label: 'Nặng' },
];
const BORDER = '#C9D3E3';

function Choice({ text, on, onPress, flex }:
  { text: string; on: boolean; onPress: () => void; flex?: boolean }) {
  return (
    <TouchableOpacity onPress={onPress} activeOpacity={0.8}
      style={{ flexBasis: flex ? 0 : '47%', flexGrow: 1, paddingVertical: 16, paddingHorizontal: 14,
        borderRadius: 14, borderWidth: 1, borderColor: on ? C.blue : BORDER,
        backgroundColor: on ? C.blue : '#fff', alignItems: flex ? 'center' : 'flex-start' }}>
      <Text style={{ fontWeight: '800', fontSize: 16, color: on ? '#fff' : C.text }}>{text}</Text>
    </TouchableOpacity>
  );
}

export default function SymptomReportScreen({ navigation }: any) {
  const { t } = useI18n();
  const [symptoms, setSymptoms] = useState<string[]>([]);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sel, setSel] = useState<string[]>([]);
  const [severity, setSeverity] = useState<SymptomSeverity>('MODERATE');
  const [dangerous, setDangerous] = useState(false);
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);

  // The symptom list comes from the catalog that Staff manage.
  useEffect(() => {
    let alive = true;
    fetchCatalogSymptoms()
      .then(list => { if (alive) setSymptoms(list.map(s => s.name)); })
      .catch(() => { if (alive) setLoadFailed(true); });
    return () => { alive = false; };
  }, []);

  const toggle = (s: string) =>
    setSel(cur => (cur.includes(s) ? cur.filter(x => x !== s) : [...cur, s]));

  const send = async () => {
    if (!sel.length || sending) return;
    setSending(true);
    try {
      await sendSymptomReport({ symptoms: sel, severity, dangerous, note: note.trim() });
      navigation.goBack();
    } catch (e) {
      Alert.alert('Chưa gửi được', t(errorKey(e instanceof ApiError ? e.code : 'UNKNOWN_ERROR')));
    } finally {
      setSending(false);
    }
  };

  const disabled = !sel.length || sending;

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
          <Card>
            <Text style={{ fontSize: 20, fontWeight: '800', color: C.text }}>Bạn đang gặp triệu chứng nào?</Text>
            <Text style={{ color: C.sub, marginTop: 6, marginBottom: 14 }}>Chạm để chọn, có thể chọn nhiều.</Text>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {symptoms.map(s => (
                <Choice key={s} text={s} on={sel.includes(s)} onPress={() => toggle(s)} />
              ))}
              {loadFailed && <Text style={{ color: C.red }}>Chưa tải được danh sách triệu chứng.</Text>}
            </View>
          </Card>

          <Card>
            <Text style={{ fontSize: 20, fontWeight: '800', color: C.text, marginBottom: 12 }}>Mức độ</Text>
            <View style={{ flexDirection: 'row', gap: 10 }}>
              {LEVELS.map(l => (
                <Choice flex key={l.key} text={l.label} on={severity === l.key}
                  onPress={() => setSeverity(l.key)} />
              ))}
            </View>
            <View style={{ height: 1, backgroundColor: C.line, marginVertical: 16 }} />
            <TouchableOpacity onPress={() => setDangerous(v => !v)} activeOpacity={0.8}
              style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
              <View style={{ width: 24, height: 24, borderRadius: 6, borderWidth: 1.5,
                borderColor: dangerous ? C.red : BORDER, backgroundColor: dangerous ? C.red : '#fff',
                alignItems: 'center', justifyContent: 'center' }}>
                {dangerous && <Ionicons name="checkmark" size={16} color="#fff" />}
              </View>
              <Text style={{ flex: 1, color: C.text, fontSize: 16 }}>Tôi thấy triệu chứng này nguy hiểm</Text>
            </TouchableOpacity>
          </Card>

          <Text style={{ fontWeight: '700', color: C.text, fontSize: 16, marginTop: 4 }}>Ghi chú thêm</Text>
          <TextInput value={note} onChangeText={setNote} multiline maxLength={500}
            placeholder="Mô tả ngắn cho bác sĩ" placeholderTextColor="#8A97AD"
            style={{ backgroundColor: '#fff', borderWidth: 1, borderColor: BORDER, borderRadius: 14,
              minHeight: 110, padding: 14, fontSize: 16, color: C.text, textAlignVertical: 'top' }} />

          <TouchableOpacity onPress={send} disabled={disabled} activeOpacity={0.85}
            style={{ backgroundColor: C.blue, borderRadius: 14, padding: 18, flexDirection: 'row',
              justifyContent: 'center', alignItems: 'center', gap: 10, opacity: disabled ? 0.5 : 1 }}>
            <Ionicons name="chatbox-outline" size={20} color="#fff" />
            <Text style={{ color: '#fff', fontWeight: '800', fontSize: 17 }}>
              {sending ? 'Đang gửi...' : 'Gửi cho bác sĩ'}
            </Text>
          </TouchableOpacity>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}

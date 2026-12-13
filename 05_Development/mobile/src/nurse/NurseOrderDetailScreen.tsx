import { Ionicons } from '@expo/vector-icons'
import { useCallback, useEffect, useState } from 'react'
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native'
import { ApiError } from '../api/client'
import {
  checkInNurseCareOrder,
  checkOutNurseCareOrder,
  confirmNurseOrderDose,
  fetchNurseCareOrderDetail,
  recordNurseOrderVitals,
  saveNurseOrderResult,
  type NurseOrderDetail,
} from '../api/nurse/careOrders'
import { confirmAction, showNotice } from '../components/dialogs'
import { ErrorBox } from '../components/ErrorBox'
import { LoadingView } from '../components/LoadingView'
import { PrimaryButton } from '../components/PrimaryButton'
import { colors, radius } from '../components/theme'
import { errorKey, useI18n } from '../i18n/context'

function pad2(n: number) {
  return String(n).padStart(2, '0')
}

function formatTimeOnly(iso: string | null): string {
  if (!iso) return '--:--'
  const d = new Date(iso)
  return `${pad2(d.getHours())}:${pad2(d.getMinutes())}`
}

function formatRange(startIso: string, endIso: string): string {
  const s = new Date(startIso)
  const e = new Date(endIso)
  return `${pad2(s.getDate())}/${pad2(s.getMonth() + 1)}/${s.getFullYear()}, ${pad2(s.getHours())}:${pad2(
    s.getMinutes(),
  )} - ${pad2(e.getHours())}:${pad2(e.getMinutes())}`
}

function parseStrictInt(raw: string): number | null {
  const cleaned = raw.trim()
  if (!cleaned) return null
  if (!/^\d+$/.test(cleaned)) return Number.NaN
  return Number.parseInt(cleaned, 10)
}

function parseStrictDecimal(raw: string): number | null {
  const cleaned = raw.trim().replace(',', '.')
  if (!cleaned) return null
  if (!/^\d+(\.\d+)?$/.test(cleaned)) return Number.NaN
  return Number.parseFloat(cleaned)
}

/** NS_ThucHienYLenh — Nurse care order execution (UC-61, UC-21, BR-04, LM-04). */
export function NurseOrderDetailScreen({ route }: any) {
  const orderId: number = route.params.orderId
  const { t } = useI18n()

  const [detail, setDetail] = useState<NurseOrderDetail | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)

  const [heartRate, setHeartRate] = useState('')
  const [spo2, setSpo2] = useState('')
  const [systolicBp, setSystolicBp] = useState('')
  const [diastolicBp, setDiastolicBp] = useState('')
  const [temperature, setTemperature] = useState('')
  const [resultNotes, setResultNotes] = useState('')

  const [busy, setBusy] = useState(false)
  const [feedback, setFeedback] = useState<{ ok: boolean; text: string } | null>(null)

  const sync = (d: NurseOrderDetail, preserveNotes = false) => {
    setDetail(d)
    if (!preserveNotes) {
      setResultNotes(d.resultNotes ?? '')
    }
  }

  const load = useCallback(async () => {
    setError(null)
    try {
      const d = await fetchNurseCareOrderDetail(orderId)
      sync(d, false)
    } catch (e) {
      setError(e instanceof ApiError ? e.code : 'UNKNOWN')
    } finally {
      setLoading(false)
    }
  }, [orderId])

  useEffect(() => {
    void load()
  }, [load])

  const handleCheckIn = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await checkInNurseCareOrder(orderId)
      sync(updated, false)
      setFeedback({ ok: true, text: 'Đã check-in thành công. Bạn có thể thực hiện y lệnh.' })
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const handleSaveVitals = async () => {
    const hr = parseStrictInt(heartRate)
    const sp = parseStrictDecimal(spo2)
    const sys = parseStrictInt(systolicBp)
    const dia = parseStrictInt(diastolicBp)
    const temp = parseStrictDecimal(temperature)

    if (hr === null && sp === null && sys === null && dia === null && temp === null) {
      setFeedback({ ok: false, text: 'Vui lòng nhập ít nhất 1 chỉ số sinh tồn.' })
      return
    }
    if (
      (hr !== null && (!Number.isFinite(hr) || hr < 30 || hr > 220)) ||
      (sp !== null && (!Number.isFinite(sp) || sp < 50 || sp > 100)) ||
      (sys !== null && (!Number.isFinite(sys) || sys < 50 || sys > 260)) ||
      (dia !== null && (!Number.isFinite(dia) || dia < 30 || dia > 160)) ||
      (temp !== null && (!Number.isFinite(temp) || temp < 34 || temp > 43))
    ) {
      setFeedback({
        ok: false,
        text: 'Chỉ số ngoài ngưỡng hợp lệ (Nhịp tim 30–220, SpO₂ 50–100%, HA 50–260 / 30–160, Nhiệt độ 34–43°C).',
      })
      return
    }
    if (sys !== null && dia !== null && sys <= dia) {
      setFeedback({ ok: false, text: 'Huyết áp tâm thu phải lớn hơn huyết áp tâm trương.' })
      return
    }

    setBusy(true)
    setFeedback(null)
    try {
      const updated = await recordNurseOrderVitals(orderId, {
        heartRate: hr ?? undefined,
        spo2: sp ?? undefined,
        systolicBp: sys ?? undefined,
        diastolicBp: dia ?? undefined,
        temperature: temp ?? undefined,
      })
      // Preserve unsaved resultNotes while refreshing detail with newly saved vitals
      sync(updated, true)
      setHeartRate('')
      setSpo2('')
      setSystolicBp('')
      setDiastolicBp('')
      setTemperature('')
      setFeedback({ ok: true, text: 'Đã lưu chỉ số sinh tồn vào hồ sơ.' })
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const handleConfirmDose = async (doseId: number) => {
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await confirmNurseOrderDose(orderId, doseId)
      // Preserve unsaved resultNotes
      sync(updated, true)
      setFeedback({ ok: true, text: 'Đã xác nhận cho uống thuốc.' })
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const handleSaveResult = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      const updated = await saveNurseOrderResult(orderId, resultNotes)
      sync(updated, false)
      setFeedback({ ok: true, text: 'Đã lưu ghi chú kết quả.' })
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const executeCheckOut = async () => {
    setBusy(true)
    setFeedback(null)
    try {
      await saveNurseOrderResult(orderId, resultNotes)
      const updated = await checkOutNurseCareOrder(orderId)
      sync(updated, false)
      showNotice('Hoàn tất y lệnh', 'Đã check-out và gửi thông báo kết quả cho bác sĩ chỉ định.')
    } catch (e) {
      setFeedback({ ok: false, text: e instanceof ApiError ? t(errorKey(e.code)) : t('error.UNKNOWN') })
    } finally {
      setBusy(false)
    }
  }

  const handleCheckOut = () => {
    if (!resultNotes.trim()) {
      setFeedback({ ok: false, text: 'Vui lòng nhập ghi chú kết quả thực hiện trước khi check-out.' })
      return
    }
    if (detail?.requiresVitals && detail.vitals.length === 0) {
      setFeedback({ ok: false, text: 'Y lệnh yêu cầu đo chỉ số sinh tồn. Vui lòng lưu ít nhất 1 lần đo.' })
      return
    }
    const pendingDoses = detail?.requiresMedAdmin
      ? detail.doses.filter((d) => d.status !== 'Taken').length
      : 0
    const confirmMsg =
      pendingDoses > 0
        ? `Còn ${pendingDoses} liều thuốc trong khung giờ chưa xác nhận. Sau khi check-out bạn sẽ không thể chỉnh sửa y lệnh này nữa. Bạn vẫn muốn hoàn tất?`
        : 'Sau khi check-out, y lệnh sẽ được chốt hoàn tất và gửi báo cáo cho bác sĩ chỉ định. Bạn chắc chắn muốn tiếp tục?'
    confirmAction(
      'Xác nhận Check-out & Hoàn tất',
      confirmMsg,
      () => {
        void executeCheckOut()
      },
      'Check-out',
    )
  }

  if (loading && !detail) return <LoadingView />
  if (error || !detail) return <ErrorBox code={error ?? 'UNKNOWN'} onRetry={load} />

  const isCompleted = detail.status === 'Completed'
  const isCheckedIn = !isCompleted && detail.checkInTime != null
  const isNotCheckedIn = !isCompleted && detail.checkInTime == null
  const step = isCompleted ? 3 : isCheckedIn ? 2 : 1

  return (
    <KeyboardAvoidingView
      style={styles.screen}
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
    >
      <ScrollView
        style={styles.screen}
        contentContainerStyle={styles.content}
        keyboardShouldPersistTaps="handled"
      >
        {/* Stepper */}
        <View style={styles.stepper}>
          {['1. Check-in', '2. Thực hiện', '3. Check-out'].map((label, idx) => {
            const active = idx + 1 <= step
            return (
              <View key={label} style={[styles.stepItem, active && styles.stepItemActive]}>
                <Text style={[styles.stepText, active && styles.stepTextActive]}>{label}</Text>
              </View>
            )
          })}
        </View>

        {/* Top feedback banner so Check-in / Vitals / Dose status is immediately visible */}
        {feedback && (
          <View style={[styles.msgBox, feedback.ok ? styles.msgOk : styles.msgErr]}>
            <Text style={[styles.msgText, feedback.ok ? styles.msgTextOk : styles.msgTextErr]}>
              {feedback.text}
            </Text>
          </View>
        )}

        {/* Order & patient info */}
        <View style={styles.card}>
          <Text style={styles.title}>{detail.orderTitle}</Text>
          <Text style={styles.subTitle}>
            {detail.orderType} · {detail.patientName} ({detail.patientCode})
          </Text>
          <Text style={styles.meta}>{formatRange(detail.scheduledStart, detail.scheduledEnd)}</Text>
          {detail.patientAddress && <Text style={styles.meta}>Địa chỉ: {detail.patientAddress}</Text>}
        </View>

        {/* Doctor instructions */}
        <View style={styles.instructionsCard}>
          <Text style={styles.instructionsTitle}>Hướng dẫn của bác sĩ (BS. {detail.doctorName})</Text>
          <Text style={styles.instructionsText}>{detail.instructions || 'Không có hướng dẫn thêm.'}</Text>
        </View>

        {/* Check-in area (NO cancel/decline button) */}
        {isNotCheckedIn && (
          <PrimaryButton
            label={busy ? 'Đang check-in...' : 'Check-in bắt đầu y lệnh'}
            busy={busy}
            onPress={handleCheckIn}
          />
        )}

        {isCheckedIn && (
          <View style={styles.checkedInBar}>
            <Ionicons name="checkmark-circle" size={20} color="#15803d" />
            <Text style={styles.checkedInText}>
              Đã check-in lúc {formatTimeOnly(detail.checkInTime)}
            </Text>
          </View>
        )}

        {isCompleted && (
          <View style={styles.checkedInBar}>
            <Ionicons name="checkmark-done-circle" size={20} color="#15803d" />
            <Text style={styles.checkedInText}>
              Hoàn tất · Check-in {formatTimeOnly(detail.checkInTime)} · Check-out{' '}
              {formatTimeOnly(detail.checkOutTime)}
            </Text>
          </View>
        )}

        {/* Vitals section (LM-04) */}
        {detail.requiresVitals && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Chỉ số sinh tồn (đo thủ công)</Text>
            {isNotCheckedIn && (
              <Text style={styles.hint}>Vui lòng Check-in để nhập chỉ số sinh tồn.</Text>
            )}
            {isCheckedIn && (
              <>
                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>Nhịp tim (bpm)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={heartRate}
                      onChangeText={setHeartRate}
                      placeholder="76"
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>SpO₂ (%)</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="decimal-pad"
                      value={spo2}
                      onChangeText={setSpo2}
                      placeholder="98"
                    />
                  </View>
                </View>
                <View style={styles.row2}>
                  <View style={styles.col}>
                    <Text style={styles.label}>HA tâm thu</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={systolicBp}
                      onChangeText={setSystolicBp}
                      placeholder="125"
                    />
                  </View>
                  <View style={styles.col}>
                    <Text style={styles.label}>HA tâm trương</Text>
                    <TextInput
                      style={styles.input}
                      keyboardType="number-pad"
                      value={diastolicBp}
                      onChangeText={setDiastolicBp}
                      placeholder="80"
                    />
                  </View>
                </View>
                <Text style={styles.label}>Nhiệt độ (°C)</Text>
                <TextInput
                  style={styles.input}
                  keyboardType="decimal-pad"
                  value={temperature}
                  onChangeText={setTemperature}
                  placeholder="36.8"
                />
                <Pressable
                  style={[styles.secondaryBtn, busy && styles.disabled]}
                  disabled={busy}
                  onPress={handleSaveVitals}
                >
                  <Text style={styles.secondaryBtnText}>Lưu chỉ số sinh tồn</Text>
                </Pressable>
              </>
            )}

            {detail.vitals.length > 0 && (
              <View style={styles.vitalsList}>
                <Text style={styles.label}>Lịch sử đo trong y lệnh ({detail.vitals.length}):</Text>
                {detail.vitals.map((v) => (
                  <Text key={v.id} style={styles.vitalRow}>
                    • {formatTimeOnly(v.measuredAt)}: Nhịp tim {v.heartRate ?? '—'}, SpO₂ {v.spo2 ?? '—'}%, HA{' '}
                    {v.systolicBp ?? '—'}/{v.diastolicBp ?? '—'}, T° {v.temperature ?? '—'}°C
                  </Text>
                ))}
              </View>
            )}
          </View>
        )}

        {/* Medication administration section (BR-04) */}
        {detail.requiresMedAdmin && (
          <View style={styles.card}>
            <Text style={styles.sectionTitle}>Ghi nhận thuốc</Text>
            <Text style={styles.hint}>
              Chỉ ghi nhận cho liều nằm trong khung giờ y lệnh khi bạn đang check-in.
            </Text>
            {detail.doses.length === 0 ? (
              <Text style={styles.meta}>Không có liều thuốc nào đến giờ trong khung giờ y lệnh này.</Text>
            ) : (
              detail.doses.map((dose) => {
                const taken = dose.status === 'Taken'
                return (
                  <View key={dose.doseId} style={styles.doseRow}>
                    <View style={{ flex: 1 }}>
                      <Text style={styles.doseName}>
                        {formatTimeOnly(dose.scheduledAt)} · {dose.medicineName}
                      </Text>
                      <Text style={styles.meta}>
                        {dose.dosage} {dose.unit} · {taken ? 'Đã cho uống' : 'Chờ uống'}
                      </Text>
                    </View>
                    {taken ? (
                      <Ionicons name="checkmark-circle" size={24} color="#15803d" />
                    ) : (
                      <Pressable
                        style={[
                          styles.confirmDoseBtn,
                          (!isCheckedIn || busy) && styles.disabled,
                        ]}
                        disabled={!isCheckedIn || busy}
                        onPress={() => handleConfirmDose(dose.doseId)}
                      >
                        <Text style={styles.confirmDoseText}>Xác nhận</Text>
                      </Pressable>
                    )}
                  </View>
                )
              })
            )}
          </View>
        )}

        {/* Result notes & Check-out */}
        <View style={styles.card}>
          <Text style={styles.sectionTitle}>Ghi chú kết quả thực hiện *</Text>
          <TextInput
            style={[styles.textarea, !isCheckedIn && styles.inputDisabled]}
            editable={isCheckedIn}
            multiline
            numberOfLines={3}
            textAlignVertical="top"
            value={resultNotes}
            onChangeText={setResultNotes}
            placeholder="Ghi nhận tình trạng bệnh nhân và kết quả thực hiện y lệnh..."
          />

          {feedback && (
            <View style={[styles.msgBox, feedback.ok ? styles.msgOk : styles.msgErr]}>
              <Text style={[styles.msgText, feedback.ok ? styles.msgTextOk : styles.msgTextErr]}>
                {feedback.text}
              </Text>
            </View>
          )}

          {isCheckedIn && (
            <View style={styles.actionStack}>
              <Pressable
                style={[styles.secondaryBtn, busy && styles.disabled]}
                disabled={busy}
                onPress={handleSaveResult}
              >
                <Text style={styles.secondaryBtnText}>Lưu kết quả</Text>
              </Pressable>
              <PrimaryButton
                label={busy ? 'Đang xử lý...' : 'Check-out & Hoàn tất'}
                busy={busy}
                disabled={!resultNotes.trim()}
                onPress={handleCheckOut}
              />
            </View>
          )}
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  )
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 14, paddingBottom: 40 },
  stepper: { flexDirection: 'row', gap: 6 },
  stepItem: {
    flex: 1,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: '#e2e8f0',
    alignItems: 'center',
  },
  stepItemActive: { backgroundColor: colors.primary },
  stepText: { fontSize: 12, fontWeight: '700', color: colors.textMuted },
  stepTextActive: { color: '#fff' },
  card: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: 14,
    gap: 8,
  },
  title: { fontSize: 17, fontWeight: '800', color: colors.text },
  subTitle: { fontSize: 14, fontWeight: '600', color: colors.primary },
  meta: { fontSize: 13, color: colors.textMuted },
  instructionsCard: {
    backgroundColor: '#eff6ff',
    borderColor: '#bfdbfe',
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: 14,
    gap: 6,
  },
  instructionsTitle: { fontSize: 14, fontWeight: '700', color: '#1e3a8a' },
  instructionsText: { fontSize: 14, color: '#1e40af', lineHeight: 20 },
  checkedInBar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: '#dcfce7',
    borderRadius: radius.md,
    padding: 12,
  },
  checkedInText: { fontSize: 14, fontWeight: '700', color: '#166534', flex: 1 },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  hint: { fontSize: 13, color: colors.textMuted, fontStyle: 'italic' },
  row2: { flexDirection: 'row', gap: 10 },
  col: { flex: 1, gap: 4 },
  label: { fontSize: 13, fontWeight: '600', color: colors.text, marginTop: 4 },
  input: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 10,
    fontSize: 14,
    color: colors.text,
  },
  textarea: {
    backgroundColor: '#fff',
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    padding: 12,
    fontSize: 14,
    color: colors.text,
    minHeight: 80,
  },
  inputDisabled: { backgroundColor: '#f1f5f9', color: colors.textMuted },
  vitalsList: {
    marginTop: 6,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingTop: 8,
    gap: 4,
  },
  vitalRow: { fontSize: 13, color: colors.text, lineHeight: 18 },
  doseRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingVertical: 8,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  doseName: { fontSize: 14, fontWeight: '700', color: colors.text },
  confirmDoseBtn: {
    backgroundColor: colors.primary,
    borderRadius: radius.md,
    paddingHorizontal: 12,
    paddingVertical: 8,
  },
  confirmDoseText: { color: '#fff', fontSize: 13, fontWeight: '700' },
  actionStack: { gap: 10, marginTop: 8 },
  secondaryBtn: {
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.md,
    paddingVertical: 12,
    alignItems: 'center',
    marginTop: 4,
  },
  secondaryBtnText: { color: colors.primary, fontSize: 15, fontWeight: '700' },
  disabled: { opacity: 0.5 },
  msgBox: { borderRadius: radius.md, padding: 10 },
  msgOk: { backgroundColor: '#dcfce7' },
  msgErr: { backgroundColor: '#fee2e2' },
  msgText: { fontSize: 13, fontWeight: '600', lineHeight: 19 },
  msgTextOk: { color: '#166534' },
  msgTextErr: { color: '#991b1b' },
})

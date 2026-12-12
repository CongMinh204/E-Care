import { Ionicons } from "@expo/vector-icons";
import { useNavigation, useRoute, type RouteProp } from "@react-navigation/native";
import { useState, type ComponentProps } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { cancelAppointment } from "../api/common/appointments";
import { ApiError } from "../api/client";
import { Card } from "../components/Card";
import { datePart, dayMonth, isoWeekday, nowLocal, timePart } from "../components/dates";
import { colors, radius } from "../components/theme";
import { errorKey, useI18n } from "../i18n/context";
import type { AppointmentRoutes } from "../navigation/routes";
import type { Appointment } from "../types/appointment";

/** The patient may cancel only up to this long before the start (the back end checks it too). */
const CANCEL_NOTICE_MINUTES = 120;

/** Shows a short message; Alert.alert is not shown on the web build, so the browser's alert is used there. */
function notify(title: string, message?: string) {
  if (Platform.OS === "web") window.alert(message ? `${title}\n${message}` : title);
  else Alert.alert(title, message);
}

/**
 * One appointment opened from the list: time, doctor, room, reason, and by status either what to do before
 * the visit (with cancelling), the result of a completed visit, or why it did not take place.
 */
export function AppointmentDetailScreen() {
  const { t } = useI18n();
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<AppointmentRoutes, "AppointmentDetail">>();
  const a = params.appointment;
  const [cancelling, setCancelling] = useState(false);

  const date = datePart(a.start);
  const upcoming = a.status === "Booked" && a.end >= nowLocal();
  // Checked in at the center: no more cancelling, the queue number is shown instead.
  const checkedIn = a.status === "Booked" && a.checkInTime !== null && date === nowLocal().slice(0, 10);
  const canCancel = upcoming && !checkedIn && a.start > nowLocal(CANCEL_NOTICE_MINUTES);

  /** Cancels, tells the result and goes back; the list reloads when it comes into view. */
  const doCancel = () => {
    setCancelling(true);
    cancelAppointment(a.appointmentId)
      .then(() => {
        notify(t("appointment.cancelDone"));
        navigation.goBack();
      })
      .catch((e: unknown) =>
        notify(t("appointment.cancelFailed"), t(errorKey(e instanceof ApiError ? e.code : "UNKNOWN"))),
      )
      .finally(() => setCancelling(false));
  };

  /** Asks first. Alert.alert with buttons does nothing on the web build, so the browser's confirm is used there. */
  const askCancel = () => {
    if (Platform.OS === "web") {
      if (window.confirm(`${t("appointment.cancelTitle")}\n${t("appointment.cancelText")}`)) doCancel();
      return;
    }
    Alert.alert(t("appointment.cancelTitle"), t("appointment.cancelText"), [
      { text: t("appointment.cancelKeep"), style: "cancel" },
      { text: t("appointment.cancelConfirm"), style: "destructive", onPress: doCancel },
    ]);
  };

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      <Card>
        <View style={styles.head}>
          {params.patientName ? (
            <View style={styles.headPerson}>
              <Ionicons name="person-outline" size={16} color={colors.primary} />
              <Text style={styles.patient}>{params.patientName}</Text>
            </View>
          ) : (
            <View />
          )}
          <StatusBadge appointment={a} waiting={checkedIn} />
        </View>

        <View style={styles.timeRow}>
          <View style={styles.timeChip}>
            <Ionicons name="time-outline" size={16} color={colors.primary} />
            <Text style={styles.timeText}>
              {timePart(a.start)} - {timePart(a.end)}
            </Text>
          </View>
          <View style={styles.timeChip}>
            <Ionicons name="calendar-outline" size={16} color={colors.primary} />
            <Text style={styles.timeText}>
              {t(`weekday.long.${isoWeekday(date)}`)}, {dayMonth(date)}/{date.slice(0, 4)}
            </Text>
          </View>
        </View>
      </Card>

      {checkedIn && a.queueNumber !== null && (
        <View style={styles.queue}>
          <Text style={styles.queueLabel}>{t("appointment.queueNumber")}</Text>
          <Text style={styles.queueNumber}>{a.queueNumber}</Text>
          <Text style={styles.queueHint}>
            {t("appointment.checkedInAt").replace("{time}", timePart(a.checkInTime ?? ""))}
          </Text>
        </View>
      )}

      <Card>
        <InfoLine icon="medkit-outline" label={t("appointment.doctor")} value={`BS. ${a.doctorName}`} />
        <InfoLine icon="pulse-outline" label={t("appointment.specialty")} value={a.specialty} />
        <InfoLine icon="business-outline" label={t("appointment.room")} value={a.room} />
        {a.reason && <InfoLine icon="chatbubble-ellipses-outline" label={t("booking.reasonLabel")} value={a.reason} />}
      </Card>

      {upcoming && !checkedIn && (
        <>
          <View style={styles.notice}>
            <Ionicons name="information-circle-outline" size={18} color={colors.primary} />
            <Text style={styles.noticeText}>{t("appointment.arriveNote")}</Text>
          </View>
          {canCancel ? (
            <Pressable
              accessibilityRole="button"
              disabled={cancelling}
              onPress={askCancel}
              style={[styles.cancelButton, cancelling && styles.cancelBusy]}
            >
              <Text style={styles.cancelText}>
                {cancelling ? t("common.loading") : t("appointment.cancel")}
              </Text>
            </Pressable>
          ) : (
            <Text style={styles.muted}>{t("appointment.cancelLate")}</Text>
          )}
        </>
      )}

      {a.status === "Completed" && (
        <Card title={t("appointment.resultTitle")}>
          <ResultDetails appointment={a} />
        </Card>
      )}

      {a.status === "Booked" && !upcoming && !checkedIn && (
        <Text style={styles.muted}>{t("appointment.pendingResult")}</Text>
      )}
      {a.status === "Cancelled" && <Text style={styles.muted}>{t("appointment.cancelledNote")}</Text>}
      {a.status === "NoShow" && <Text style={styles.muted}>{t("appointment.noShowNote")}</Text>}
    </ScrollView>
  );
}

function StatusBadge({ appointment, waiting }: { appointment: Appointment; waiting: boolean }) {
  const { t } = useI18n();
  const done = appointment.status === "Completed";
  const off = appointment.status === "Cancelled" || appointment.status === "NoShow";
  const pending = appointment.status === "Booked" && appointment.end < nowLocal();
  return (
    <View style={[styles.badge, done && styles.badgeDone, off && styles.badgeOff]}>
      <Text style={[styles.badgeText, done && styles.badgeTextDone, off && styles.badgeTextOff]}>
        {waiting
          ? t("appointment.status.Waiting")
          : pending
            ? t("appointment.status.Pending")
            : t(`appointment.status.${appointment.status}`)}
      </Text>
    </View>
  );
}

function InfoLine({
  icon,
  label,
  value,
}: {
  icon: ComponentProps<typeof Ionicons>["name"];
  label: string;
  value: string;
}) {
  return (
    <View style={styles.info}>
      <Ionicons name={icon} size={18} color={colors.textMuted} style={styles.infoIcon} />
      <View style={styles.infoBody}>
        <Text style={styles.infoLabel}>{label}</Text>
        <Text style={styles.infoValue}>{value}</Text>
      </View>
    </View>
  );
}

/** The result of a completed visit: diagnosis, findings, conclusion, advice and the doctor's note. */
function ResultDetails({ appointment: a }: { appointment: Appointment }) {
  const { t } = useI18n();
  const lines: [string, string | null][] = [
    [t("appointment.diagnosis"), a.diagnosis],
    [t("appointment.findings"), a.findings],
    [t("appointment.conclusion"), a.conclusion],
    [t("appointment.advice"), a.advice],
  ];
  return (
    <View style={styles.result}>
      {lines
        .filter(([, value]) => value)
        .map(([label, value]) => (
          <View key={label}>
            <Text style={styles.infoLabel}>{label}</Text>
            <Text style={styles.resultValue}>{value}</Text>
          </View>
        ))}
      {a.medicines?.length > 0 && (
        <View>
          <Text style={styles.infoLabel}>{t("appointment.medicines")}</Text>
          {a.medicines.map((m, i) => (
            <View key={m.itemId} style={styles.medicine}>
              <Text style={styles.bold}>
                {i + 1}. {m.medicineName} {m.dosage} {m.unit}
              </Text>
              <Text style={styles.medicineLine}>
                {t("appointment.medicineDose")
                  .replace("{n}", String(m.frequencyPerDay))
                  .replace("{times}", m.scheduleTimes.split(",").join(", "))
                  .replace("{days}", String(m.durationDays))}
              </Text>
              {m.instructions && <Text style={styles.medicineLine}>{m.instructions}</Text>}
            </View>
          ))}
          <Text style={[styles.muted, styles.noteHint]}>{t("appointment.medicineHint")}</Text>
        </View>
      )}
      {(a.frequencyNote || a.suggestedReexamDate) && (
        <View style={styles.note}>
          <Text style={styles.bold}>{t("appointment.doctorNote")}</Text>
          {a.frequencyNote && <Text style={styles.resultValue}>{a.frequencyNote}</Text>}
          {a.suggestedReexamDate && (
            <Text style={styles.resultValue}>
              <Text style={styles.bold}>{t("appointment.reexam")}: </Text>
              {a.suggestedReexamDate.slice(5, 7)}/{a.suggestedReexamDate.slice(0, 4)}
            </Text>
          )}
          <Text style={[styles.muted, styles.noteHint]}>{t("appointment.noteHint")}</Text>
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12 },
  muted: { color: colors.textMuted, fontSize: 14, textAlign: "center" },
  bold: { fontWeight: "700", color: colors.text },
  head: { flexDirection: "row", justifyContent: "space-between", alignItems: "center" },
  headPerson: { flexDirection: "row", alignItems: "center", gap: 6, flexShrink: 1 },
  patient: { fontSize: 16, fontWeight: "700", color: colors.primary },
  timeRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 14 },
  timeChip: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  timeText: { fontSize: 16, fontWeight: "700", color: colors.primary },
  info: { flexDirection: "row", gap: 10, paddingVertical: 8 },
  infoIcon: { marginTop: 2 },
  infoBody: { flex: 1 },
  infoLabel: { fontSize: 13, color: colors.textMuted },
  infoValue: { fontSize: 16, color: colors.text, marginTop: 2 },
  notice: {
    flexDirection: "row",
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
  },
  noticeText: { flex: 1, fontSize: 14, lineHeight: 20, color: colors.primaryDark },
  cancelButton: {
    alignItems: "center",
    paddingVertical: 12,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.danger,
    backgroundColor: colors.card,
  },
  cancelBusy: { opacity: 0.6 },
  cancelText: { color: colors.danger, fontSize: 15, fontWeight: "700" },
  badge: { backgroundColor: colors.primarySoft, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 4 },
  badgeDone: { backgroundColor: colors.successSoft },
  badgeOff: { backgroundColor: colors.disabled },
  badgeText: { fontSize: 13, fontWeight: "700", color: colors.primary },
  badgeTextDone: { color: colors.success },
  badgeTextOff: { color: colors.textMuted },
  queue: {
    alignItems: "center",
    paddingVertical: 18,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  queueLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
  queueNumber: { fontSize: 56, fontWeight: "800", color: colors.danger, lineHeight: 64 },
  queueHint: { fontSize: 13, color: colors.textMuted, textAlign: "center", paddingHorizontal: 16 },
  result: { gap: 12 },
  resultValue: { fontSize: 15, lineHeight: 21, color: colors.text, marginTop: 2 },
  medicine: { marginTop: 8, paddingLeft: 8, borderLeftWidth: 3, borderLeftColor: colors.primarySoft },
  medicineLine: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  note: { padding: 12, borderRadius: radius.md, backgroundColor: colors.primarySoft, gap: 4 },
  noteHint: { fontSize: 12, marginTop: 6, textAlign: "left" },
});

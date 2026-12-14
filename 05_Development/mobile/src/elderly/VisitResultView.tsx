import { Ionicons } from "@expo/vector-icons";
import { useState, type ComponentProps, type ReactNode } from "react";
import { Alert, Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { ApiError } from "../api/client";
import { openVisitResultPdf } from "../api/common/visitResult";
import { datePart, dayMonth, isoWeekday, timePart } from "../components/dates";
import { colors, radius } from "../components/theme";
import { errorKey, useI18n } from "../i18n/context";
import type { Appointment, PrescribedMedicine } from "../types/appointment";

type IconName = ComponentProps<typeof Ionicons>["name"];
type SectionKey = "files" | "result" | "medicines" | "note";

/**
 * A completed visit as a health record (UC-27): patient header, then sections that open one at a time:
 * the result PDF, the exam result, the medicines and the doctor's note. The bar at the bottom moves to the
 * previous or next completed visit.
 */
export function VisitResultView({
  appointment: a,
  patientName,
  onPrev,
  onNext,
}: {
  appointment: Appointment;
  patientName?: string;
  onPrev: (() => void) | null;
  onNext: (() => void) | null;
}) {
  const { t } = useI18n();
  const [open, setOpen] = useState<SectionKey | null>("result");
  const toggle = (key: SectionKey) => setOpen((current) => (current === key ? null : key));
  const date = datePart(a.start);
  const hasNote = Boolean(a.frequencyNote || a.suggestedReexamDate);

  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.hero}>
          <View style={styles.heroIcon}>
            <Ionicons name="medkit" size={30} color={colors.primary} />
          </View>
          <View style={styles.heroBody}>
            {patientName && <Text style={styles.heroName}>{patientName.toUpperCase()}</Text>}
            <View style={styles.chip}>
              <Text style={styles.chipText}>{t("record.outpatient")}</Text>
            </View>
            <HeroLine label={t("record.visitDate")}>
              {t(`weekday.long.${isoWeekday(date)}`)}, {dayMonth(date)}/{date.slice(0, 4)} · {timePart(a.start)}
            </HeroLine>
            <HeroLine label={t("record.doctor")}>BS. {a.doctorName}</HeroLine>
          </View>
        </View>

        <Section icon="document-attach-outline" title={t("record.files")} open={open === "files"} onPress={() => toggle("files")}>
          <PdfRow appointmentId={a.appointmentId} />
        </Section>

        <Section icon="medkit-outline" title={t("record.result")} open={open === "result"} onPress={() => toggle("result")}>
          <Text style={styles.examTitle}>{t("record.examOf").replace("{specialty}", a.specialty.toUpperCase())}</Text>
          <KeyValue label={t("record.doctor")} value={a.doctorName} />
          <KeyValue label={t("record.room")} value={a.room} />
          {a.reason && <KeyValue label={t("record.symptoms")} value={a.reason} />}
          <View style={styles.conclusionHead}>
            <Text style={styles.conclusionHeadText}>{t("record.conclusionHead")}</Text>
            <View style={styles.rule} />
          </View>
          <Fact label={t("appointment.diagnosis")} value={a.diagnosis} strong />
          <Fact label={t("appointment.findings")} value={a.findings} />
          <Fact label={t("appointment.conclusion")} value={a.conclusion} />
          <Fact label={t("appointment.advice")} value={a.advice} />
        </Section>

        <Section icon="bandage-outline" title={t("record.medicines")} open={open === "medicines"} onPress={() => toggle("medicines")}>
          {a.medicines?.length ? (
            <>
              <Text style={styles.rxTitle}>{t("record.prescriptionOf").replace("{name}", a.doctorName)}</Text>
              <View style={styles.tableHead}>
                <Text style={[styles.th, styles.colNo]}>{t("record.col.no")}</Text>
                <Text style={[styles.th, styles.colName]}>{t("record.col.name")}</Text>
                <Text style={[styles.th, styles.colQty]}>{t("record.col.qty")}</Text>
              </View>
              {a.medicines.map((m, i) => (
                <View key={m.itemId} style={[styles.tr, i % 2 === 1 && styles.trAlt]}>
                  <Text style={[styles.td, styles.colNo]}>{String(i + 1).padStart(3, "0")}</Text>
                  <View style={styles.colName}>
                    <Text style={styles.medName}>{m.medicineName}</Text>
                    <Text style={styles.medUse}>{usage(m)}</Text>
                  </View>
                  <Text style={[styles.td, styles.colQty]}>
                    <Text style={styles.qty}>{quantity(m).amount}</Text> {quantity(m).unit}
                  </Text>
                </View>
              ))}
              <Text style={styles.hint}>{t("appointment.medicineHint")}</Text>
            </>
          ) : (
            <Text style={styles.muted}>{t("record.noMedicine")}</Text>
          )}
        </Section>

        {hasNote && (
          <Section icon="create-outline" title={t("record.note")} open={open === "note"} onPress={() => toggle("note")}>
            {a.frequencyNote && <Text style={styles.value}>{a.frequencyNote}</Text>}
            {a.suggestedReexamDate && (
              <KeyValue
                label={t("appointment.reexam")}
                value={`${a.suggestedReexamDate.slice(8, 10)}/${a.suggestedReexamDate.slice(5, 7)}/${a.suggestedReexamDate.slice(0, 4)}`}
              />
            )}
            <Text style={styles.hint}>{t("appointment.noteHint")}</Text>
          </Section>
        )}
      </ScrollView>

      <View style={styles.bottomBar}>
        <NavButton icon="arrow-back" label={t("record.prev")} onPress={onPrev} />
        <View style={styles.bottomDivider} />
        <NavButton icon="arrow-forward" label={t("record.next")} onPress={onNext} iconAfter />
      </View>
    </View>
  );
}

/** "1 viên × 2 lần/ngày (08:00, 20:00) · 30 ngày · Sau ăn" */
function usage(m: PrescribedMedicine): string {
  const parts = [`${m.dosage} ${m.unit.toLowerCase()} × ${m.frequencyPerDay} lần/ngày (${m.scheduleTimes.split(",").map((s) => s.trim()).join(", ")})`, `${m.durationDays} ngày`];
  if (m.instructions) parts.push(m.instructions);
  return parts.join(" · ");
}

/** Total for the course (dose × times a day × days) when the dose is a number, as on the PDF. */
function quantity(m: PrescribedMedicine): { amount: string; unit: string } {
  const dose = Number(m.dosage.trim().replace(",", "."));
  if (Number.isFinite(dose) && m.dosage.trim() !== "") {
    const total = Math.round(dose * m.frequencyPerDay * m.durationDays * 100) / 100;
    return { amount: String(total), unit: m.unit };
  }
  return { amount: String(m.frequencyPerDay * m.durationDays), unit: "lần dùng" };
}

function HeroLine({ label, children }: { label: string; children: ReactNode }) {
  return (
    <View style={styles.heroLine}>
      <Text style={styles.heroLabel}>{label}</Text>
      <Text style={styles.heroValue}>{children}</Text>
    </View>
  );
}

function Section({
  icon,
  title,
  open,
  onPress,
  children,
}: {
  icon: IconName;
  title: string;
  open: boolean;
  onPress: () => void;
  children: ReactNode;
}) {
  return (
    <View style={[styles.section, open && styles.sectionOpen]}>
      <Pressable
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        onPress={onPress}
        style={[styles.sectionHead, open && styles.sectionHeadOpen]}
      >
        <Ionicons name={icon} size={24} color={open ? colors.textOnPrimary : colors.primary} />
        <Text style={[styles.sectionTitle, open && styles.sectionTitleOpen]}>{title}</Text>
        <Ionicons
          name={open ? "chevron-down" : "chevron-forward"}
          size={20}
          color={open ? colors.textOnPrimary : colors.textMuted}
        />
      </Pressable>
      {open && <View style={styles.sectionBody}>{children}</View>}
    </View>
  );
}

function PdfRow({ appointmentId }: { appointmentId: number }) {
  const { t } = useI18n();
  const [busy, setBusy] = useState(false);

  const open = () => {
    setBusy(true);
    openVisitResultPdf(appointmentId)
      .catch((e: unknown) => {
        const message = t(errorKey(e instanceof ApiError ? e.code : "UNKNOWN"));
        if (Platform.OS === "web") window.alert(`${t("record.pdfFailed")}\n${message}`);
        else Alert.alert(t("record.pdfFailed"), message);
      })
      .finally(() => setBusy(false));
  };

  return (
    <Pressable accessibilityRole="button" disabled={busy} onPress={open} style={[styles.pdfRow, busy && styles.busy]}>
      <View style={styles.pdfIcon}>
        <Ionicons name="document-text" size={22} color={colors.danger} />
        <Text style={styles.pdfBadge}>PDF</Text>
      </View>
      <View style={styles.pdfBody}>
        <Text style={styles.pdfName}>{t("record.pdfName")}</Text>
        <Text style={styles.pdfHint}>{busy ? t("record.pdfOpening") : t("record.pdfHint")}</Text>
      </View>
      <Ionicons name="chevron-forward" size={20} color={colors.textMuted} />
    </Pressable>
  );
}

function KeyValue({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.kv}>
      <Text style={styles.kvLabel}>{label}</Text>
      <Text style={styles.kvValue}>{value}</Text>
    </View>
  );
}

function Fact({ label, value, strong }: { label: string; value: string | null; strong?: boolean }) {
  if (!value) return null;
  return (
    <View style={styles.fact}>
      <Text style={styles.factLabel}>{label}</Text>
      <Text style={[styles.value, strong && styles.valueStrong]}>{value}</Text>
    </View>
  );
}

function NavButton({
  icon,
  label,
  onPress,
  iconAfter,
}: {
  icon: IconName;
  label: string;
  onPress: (() => void) | null;
  iconAfter?: boolean;
}) {
  const color = onPress ? colors.primary : colors.disabledText;
  return (
    <Pressable
      accessibilityRole="button"
      disabled={!onPress}
      onPress={onPress ?? undefined}
      style={[styles.navButton, iconAfter && styles.navButtonEnd]}
    >
      {!iconAfter && <Ionicons name={icon} size={22} color={color} />}
      <Text style={[styles.navLabel, { color }]}>{label}</Text>
      {iconAfter && <Ionicons name={icon} size={22} color={color} />}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12, paddingBottom: 28 },
  muted: { color: colors.textMuted, fontSize: 15 },
  hint: { color: colors.textMuted, fontSize: 12, marginTop: 10 },
  busy: { opacity: 0.6 },

  hero: { flexDirection: "row", gap: 14, paddingVertical: 6, alignItems: "flex-start" },
  heroIcon: {
    width: 64,
    height: 64,
    borderRadius: 32,
    borderWidth: 2,
    borderColor: colors.primary,
    backgroundColor: colors.card,
    alignItems: "center",
    justifyContent: "center",
  },
  heroBody: { flex: 1, gap: 6 },
  heroName: { fontSize: 19, fontWeight: "800", color: colors.text, letterSpacing: 0.3 },
  chip: {
    alignSelf: "flex-start",
    backgroundColor: colors.primarySoft,
    borderRadius: radius.sm,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  chipText: { color: colors.primary, fontWeight: "700", fontSize: 14 },
  heroLine: { flexDirection: "row", gap: 10 },
  heroLabel: { width: 82, fontSize: 15, color: colors.textMuted },
  heroValue: { flex: 1, fontSize: 15, color: colors.text, fontWeight: "600" },

  section: { borderRadius: radius.lg, backgroundColor: colors.card, overflow: "hidden", borderWidth: 1, borderColor: colors.border },
  sectionOpen: { borderColor: colors.primary },
  sectionHead: { flexDirection: "row", alignItems: "center", gap: 14, paddingHorizontal: 16, paddingVertical: 16 },
  sectionHeadOpen: { backgroundColor: colors.primary },
  sectionTitle: { flex: 1, fontSize: 18, fontWeight: "700", color: colors.primary },
  sectionTitleOpen: { color: colors.textOnPrimary },
  sectionBody: { padding: 16, gap: 8 },

  pdfRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
  },
  pdfIcon: { alignItems: "center", width: 36 },
  pdfBadge: { fontSize: 9, fontWeight: "800", color: colors.textOnPrimary, backgroundColor: colors.danger, paddingHorizontal: 3, borderRadius: 2, marginTop: -6 },
  pdfBody: { flex: 1 },
  pdfName: { fontSize: 16, fontWeight: "600", color: colors.text },
  pdfHint: { fontSize: 13, color: colors.textMuted, marginTop: 2 },

  examTitle: { fontSize: 18, fontWeight: "700", color: colors.primary, marginBottom: 4 },
  kv: { flexDirection: "row", gap: 12 },
  kvLabel: { width: 110, fontSize: 15, color: colors.textMuted },
  kvValue: { flex: 1, fontSize: 15, color: colors.text },
  conclusionHead: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: 10 },
  conclusionHeadText: { fontSize: 17, fontWeight: "800", color: colors.primary },
  rule: { flex: 1, height: 1, backgroundColor: colors.border },
  fact: { marginTop: 4 },
  factLabel: { fontSize: 15, fontWeight: "600", color: colors.text },
  value: { fontSize: 15, lineHeight: 22, color: colors.text, marginTop: 2 },
  valueStrong: { fontWeight: "700" },

  rxTitle: { fontSize: 16, fontWeight: "600", color: colors.text, marginBottom: 4 },
  tableHead: { flexDirection: "row", backgroundColor: "#D9F1EC", paddingVertical: 10, paddingHorizontal: 8, borderRadius: radius.sm },
  th: { fontSize: 14, fontWeight: "700", color: colors.primaryDark },
  tr: { flexDirection: "row", paddingVertical: 12, paddingHorizontal: 8, alignItems: "flex-start" },
  trAlt: { backgroundColor: "#F7F8FA" },
  td: { fontSize: 15, color: colors.text },
  colNo: { width: 44 },
  colName: { flex: 1, paddingRight: 8 },
  colQty: { width: 86, textAlign: "right" },
  medName: { fontSize: 16, fontWeight: "700", color: colors.text },
  medUse: { fontSize: 13, color: colors.textMuted, marginTop: 3, lineHeight: 18 },
  qty: { fontWeight: "800" },

  bottomBar: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: colors.card,
    borderTopWidth: 1,
    borderTopColor: colors.border,
    paddingVertical: 14,
    paddingHorizontal: 12,
  },
  bottomDivider: { width: 1, height: 34, backgroundColor: colors.primary },
  navButton: { flex: 1, flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 6 },
  navButtonEnd: { justifyContent: "flex-end" },
  navLabel: { fontSize: 16, fontWeight: "600" },
});

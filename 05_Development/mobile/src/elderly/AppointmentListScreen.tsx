import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from "@react-navigation/native";
import { useCallback, useState } from "react";
import { ScrollView, StyleSheet, Text, View } from "react-native";
import { fetchAppointments } from "../api/common/appointments";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth-context";
import { Card } from "../components/Card";
import { dayMonth, datePart } from "../components/dates";
import { ErrorBox } from "../components/ErrorBox";
import { LoadingView } from "../components/LoadingView";
import { PrimaryButton } from "../components/PrimaryButton";
import { colors } from "../components/theme";
import { useI18n } from "../i18n/context";
import type { AppointmentRoutes } from "../navigation/routes";
import type { Appointment } from "../types/appointment";
import { AppointmentCard } from "../components/AppointmentCard";
import { PatientSwitcher } from "../components/PatientSwitcher";
import { useBookablePatients } from "../components/useBookablePatients";

interface Loaded {
  patientId: number;
  appointments: Appointment[];
  error: string | null;
}

/** Local "now" as "yyyy-MM-ddTHH:mm:ss", comparable with the back end's date-times. */
function nowLocal(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
}

/**
 * Appointments and results (mock-ups ND_LichKham and NN_LichKham): upcoming appointments,
 * the latest result and the history. The family member chooses which linked patient to show.
 */
export function AppointmentListScreen() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigation = useNavigation<NavigationProp<AppointmentRoutes>>();
  const route = useRoute<RouteProp<AppointmentRoutes, "Appointments">>();
  const people = useBookablePatients(route.params?.patientId);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);

  const patientId = people.selected?.patientId;

  // Reload every time the screen comes into view (for example after booking).
  useFocusEffect(
    useCallback(() => {
      if (patientId === undefined) return;
      let cancelled = false;
      fetchAppointments(patientId)
        .then(
          (appointments) =>
            !cancelled && setLoaded({ patientId, appointments, error: null }),
        )
        .catch((e: unknown) => {
          if (!cancelled)
            setLoaded({
              patientId,
              appointments: [],
              error: e instanceof ApiError ? e.code : "UNKNOWN",
            });
        });
      return () => {
        cancelled = true;
      };
    }, [patientId, attempt]),
  );

  if (people.loading) return <LoadingView />;
  if (people.error) {
    return (
      <View style={styles.padded}>
        <ErrorBox code={people.error} onRetry={people.reload} />
      </View>
    );
  }
  if (!people.selected) {
    return (
      <View style={styles.padded}>
        <Text style={styles.muted}>{t("appointment.noPatient")}</Text>
      </View>
    );
  }

  const current = loaded?.patientId === patientId ? loaded : null;
  const now = nowLocal();
  const all = current?.appointments ?? [];
  const upcoming = all
    .filter((a) => a.status === "Booked" && a.end >= now)
    .reverse();
  const latestResult = all.find((a) => a.status === "Completed");
  const history = all.filter((a) => !upcoming.includes(a));

  return (
    <ScrollView style={styles.screen} contentContainerStyle={styles.content}>
      {user?.role === "FAMILY_MEMBER" && (
        <PatientSwitcher
          patients={people.patients}
          selected={people.selected}
          onSelect={people.select}
        />
      )}

      {!current ? (
        <Text style={styles.muted}>{t("common.loading")}</Text>
      ) : current.error ? (
        <ErrorBox
          code={current.error}
          onRetry={() => setAttempt((n) => n + 1)}
        />
      ) : (
        <>
          <Card>
            <View style={styles.upcoming}>
              {upcoming.length === 0 ? (
                <Text style={styles.muted}>
                  {t("appointment.upcomingEmpty")}
                </Text>
              ) : (
                upcoming.map((a) => (
                  <AppointmentCard key={a.appointmentId} appointment={a} />
                ))
              )}
            </View>
            <PrimaryButton
              label={`+  ${t("appointment.bookNew")}`}
              onPress={() =>
                navigation.navigate("BookAppointment", {
                  patientId: people.selected?.patientId,
                })
              }
              style={styles.bookButton}
            />
          </Card>

          {latestResult && (
            <Card>
              <View style={styles.resultHeader}>
                <Text style={styles.cardTitle}>
                  {t("appointment.latestResult")}
                </Text>
                <Text style={styles.doneBadge}>
                  ● {t("appointment.status.Completed")}
                </Text>
              </View>
              <Text style={styles.muted}>
                {dayMonth(datePart(latestResult.start))}/
                {latestResult.start.slice(0, 4)} · BS. {latestResult.doctorName}
              </Text>
              {latestResult.findings && (
                <Text style={styles.resultLine}>
                  <Text style={styles.bold}>{t("appointment.findings")}: </Text>
                  {latestResult.findings}
                </Text>
              )}
              {latestResult.conclusion && (
                <Text style={styles.resultLine}>
                  <Text style={styles.bold}>
                    {t("appointment.conclusion")}:{" "}
                  </Text>
                  {latestResult.conclusion}
                </Text>
              )}
              {(latestResult.frequencyNote ||
                latestResult.suggestedReexamDate) && (
                <View style={styles.note}>
                  <Text style={styles.bold}>{t("appointment.doctorNote")}</Text>
                  {latestResult.frequencyNote && (
                    <Text style={styles.resultLine}>
                      {latestResult.frequencyNote}
                    </Text>
                  )}
                  {latestResult.suggestedReexamDate && (
                    <Text style={styles.resultLine}>
                      <Text style={styles.bold}>
                        {t("appointment.reexam")}:{" "}
                      </Text>
                      {latestResult.suggestedReexamDate.slice(5, 7)}/
                      {latestResult.suggestedReexamDate.slice(0, 4)}
                    </Text>
                  )}
                  <Text style={[styles.muted, styles.noteHint]}>
                    {t("appointment.noteHint")}
                  </Text>
                </View>
              )}
            </Card>
          )}

          {history.length > 0 && (
            <Card title={t("appointment.history")}>
              <View style={styles.history}>
                {history.map((a) => (
                  <AppointmentCard key={a.appointmentId} appointment={a} />
                ))}
              </View>
            </Card>
          )}
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 12 },
  padded: { flex: 1, padding: 16, backgroundColor: colors.background },
  muted: { color: colors.textMuted, fontSize: 14 },
  upcoming: { gap: 16 },
  bookButton: { marginTop: 16 },
  cardTitle: { fontSize: 16, fontWeight: "700", color: colors.text },
  resultHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 4,
  },
  doneBadge: { color: colors.success, fontSize: 12, fontWeight: "600" },
  resultLine: {
    fontSize: 14,
    color: colors.text,
    marginTop: 8,
    lineHeight: 20,
  },
  bold: { fontWeight: "700" },
  history: { gap: 16 },
  note: {
    marginTop: 12,
    padding: 12,
    borderRadius: 12,
    backgroundColor: colors.primarySoft,
  },
  noteHint: { fontSize: 12, marginTop: 8 },
});

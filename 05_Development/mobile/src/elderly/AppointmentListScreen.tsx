import { Ionicons } from "@expo/vector-icons";
import {
  useFocusEffect,
  useNavigation,
  useRoute,
  type NavigationProp,
  type RouteProp,
} from "@react-navigation/native";
import { useCallback, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { fetchAppointments } from "../api/common/appointments";
import { ApiError } from "../api/client";
import { useAuth } from "../auth/auth-context";
import { AppointmentCard } from "../components/AppointmentCard";
import { nowLocal } from "../components/dates";
import { ErrorBox } from "../components/ErrorBox";
import { LoadingView } from "../components/LoadingView";
import { PatientSwitcher } from "../components/PatientSwitcher";
import { PrimaryButton } from "../components/PrimaryButton";
import { colors, radius } from "../components/theme";
import { useBookablePatients } from "../components/useBookablePatients";
import { useI18n } from "../i18n/context";
import type { AppointmentRoutes } from "../navigation/routes";
import type { Appointment } from "../types/appointment";

interface Loaded {
  patientId: number;
  appointments: Appointment[];
  error: string | null;
}

type Tab = "upcoming" | "history";

/**
 * Appointments (mock-ups ND_LichKham and NN_LichKham) in two tabs: upcoming appointments and the history of
 * past visits. Tapping a card opens its details (time, doctor, room, result). The family member chooses which
 * linked patient to show.
 */
export function AppointmentListScreen() {
  const { t } = useI18n();
  const { user } = useAuth();
  const navigation = useNavigation<NavigationProp<AppointmentRoutes>>();
  const route = useRoute<RouteProp<AppointmentRoutes, "Appointments">>();
  const people = useBookablePatients(route.params?.patientId);
  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [attempt, setAttempt] = useState(0);
  const [tab, setTab] = useState<Tab>("upcoming");

  const patientId = people.selected?.patientId;

  // Reload every time the screen comes into view (after booking or cancelling in the detail screen).
  useFocusEffect(
    useCallback(() => {
      if (patientId === undefined) return;
      let cancelled = false;
      fetchAppointments(patientId)
        .then((appointments) => !cancelled && setLoaded({ patientId, appointments, error: null }))
        .catch((e: unknown) => {
          if (!cancelled) {
            setLoaded({ patientId, appointments: [], error: e instanceof ApiError ? e.code : "UNKNOWN" });
          }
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
  // The API returns newest first: upcoming are shown soonest first, the history newest first.
  const all = current?.appointments ?? [];
  // Upcoming: booked and not over yet, or checked in today and still waiting (a late arrival is still waiting).
  const today = now.slice(0, 10);
  const upcoming = all
    .filter(
      (a) => a.status === "Booked" && (a.end >= now || (a.checkInTime !== null && a.start.startsWith(today))),
    )
    .reverse();
  const history = all.filter((a) => !upcoming.includes(a));
  const shown = tab === "upcoming" ? upcoming : history;
  const patientName = people.selected.fullName;

  // Completed visits, newest first: the result screen moves between them.
  const visits = all.filter((a) => a.status === "Completed");
  const openDetail = (appointment: Appointment) =>
    navigation.navigate("AppointmentDetail", { appointment, patientName, visits });

  return (
    <View style={styles.screen}>
      {user?.role === "FAMILY_MEMBER" && (
        <View style={styles.switcher}>
          <PatientSwitcher patients={people.patients} selected={people.selected} onSelect={people.select} />
        </View>
      )}

      <View style={styles.tabs} accessibilityRole="tablist">
        <TabButton
          label={t("appointment.tabUpcoming")}
          count={current ? upcoming.length : undefined}
          active={tab === "upcoming"}
          onPress={() => setTab("upcoming")}
        />
        <TabButton
          label={t("appointment.tabHistory")}
          count={current ? history.length : undefined}
          active={tab === "history"}
          onPress={() => setTab("history")}
        />
      </View>

      <ScrollView contentContainerStyle={styles.content}>
        {!current ? (
          <Text style={styles.muted}>{t("common.loading")}</Text>
        ) : current.error ? (
          <ErrorBox code={current.error} onRetry={() => setAttempt((n) => n + 1)} />
        ) : shown.length === 0 ? (
          <View style={styles.empty}>
            <Ionicons name="calendar-clear-outline" size={40} color={colors.disabledText} />
            <Text style={styles.muted}>
              {t(tab === "upcoming" ? "appointment.upcomingEmpty" : "appointment.historyEmpty")}
            </Text>
          </View>
        ) : (
          shown.map((a) => (
            <Pressable
              key={a.appointmentId}
              accessibilityRole="button"
              accessibilityHint={t("appointment.viewDetail")}
              onPress={() => openDetail(a)}
              style={({ pressed }) => [styles.item, pressed && styles.itemPressed]}
            >
              <View style={styles.itemCard}>
                <AppointmentCard appointment={a} />
              </View>
              <View style={styles.itemFooter}>
                <Text style={styles.itemLink}>
                  {t(a.status === "Completed" ? "appointment.viewResult" : "appointment.viewDetail")}
                </Text>
                <Ionicons name="chevron-forward" size={16} color={colors.primary} />
              </View>
            </Pressable>
          ))
        )}

        {tab === "upcoming" && (
          <PrimaryButton
            label={`+  ${t("appointment.bookNew")}`}
            onPress={() => navigation.navigate("BookAppointment", { patientId })}
            style={styles.bookButton}
          />
        )}
      </ScrollView>
    </View>
  );
}

function TabButton({
  label,
  count,
  active,
  onPress,
}: {
  label: string;
  count?: number;
  active: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      accessibilityRole="tab"
      accessibilityState={{ selected: active }}
      onPress={onPress}
      style={[styles.tab, active && styles.tabActive]}
    >
      <Text style={[styles.tabText, active && styles.tabTextActive]}>
        {label}
        {count !== undefined ? ` (${count})` : ""}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  padded: { flex: 1, padding: 16, backgroundColor: colors.background },
  switcher: { paddingHorizontal: 16, paddingTop: 12 },
  tabs: {
    flexDirection: "row",
    backgroundColor: colors.card,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    marginTop: 12,
  },
  tab: {
    flex: 1,
    alignItems: "center",
    paddingVertical: 14,
    borderBottomWidth: 3,
    borderBottomColor: "transparent",
  },
  tabActive: { borderBottomColor: colors.primary },
  tabText: { fontSize: 15, fontWeight: "600", color: colors.textMuted },
  tabTextActive: { color: colors.primary, fontWeight: "700" },
  content: { padding: 16, gap: 12 },
  muted: { color: colors.textMuted, fontSize: 14, textAlign: "center" },
  empty: { alignItems: "center", gap: 8, paddingVertical: 32 },
  item: {
    backgroundColor: colors.card,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: "hidden",
  },
  itemPressed: { opacity: 0.85 },
  itemCard: { padding: 14 },
  itemFooter: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 4,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
  itemLink: { color: colors.primary, fontSize: 14, fontWeight: "600" },
  bookButton: { marginTop: 4 },
});

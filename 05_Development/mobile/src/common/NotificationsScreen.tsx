import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect, useNavigation } from "@react-navigation/native";
import { useCallback, useLayoutEffect, useState, type ComponentProps } from "react";
import { FlatList, Pressable, RefreshControl, StyleSheet, Text, View } from "react-native";
import { ApiError } from "../api/client";
import { fetchNotifications, markAllNotificationsRead, markNotificationRead } from "../api/common/notifications";
import { ErrorBox } from "../components/ErrorBox";
import { LoadingView } from "../components/LoadingView";
import { colors, radius } from "../components/theme";
import { useI18n } from "../i18n/context";
import type { NotificationItem, NotificationList } from "../types/notification";

type IconName = ComponentProps<typeof Ionicons>["name"];

/** Icon and colour by what the notification is about (its type prefix). */
function kindOf(type: string): { icon: IconName; color: string; soft: string } {
  if (type.startsWith("MEDICATION")) return { icon: "medical-outline", color: colors.danger, soft: colors.dangerSoft };
  if (type.startsWith("APPOINTMENT") || type.startsWith("REEXAM")) return { icon: "calendar-outline", color: colors.primary, soft: colors.primarySoft };
  if (type.startsWith("CAREGIVER_TASK")) return { icon: "heart-outline", color: "#C2410C", soft: "#FFEDD5" };
  if (type.startsWith("NURSING_ORDER")) return { icon: "medkit-outline", color: colors.success, soft: colors.successSoft };
  if (type.startsWith("FAMILY_LINK")) return { icon: "people-outline", color: "#7C3AED", soft: "#EDE9FE" };
  return { icon: "notifications-outline", color: colors.textMuted, soft: colors.disabled };
}

/**
 * UC-47 View Notifications on mobile (every mobile role): the user's in-app notifications, newest first.
 * Tapping an unread one marks it read; "Đọc tất cả" marks them all. The list reloads each time the screen opens.
 */
export function NotificationsScreen() {
  const { t } = useI18n();
  const navigation = useNavigation();
  const [data, setData] = useState<NotificationList | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    try {
      setData(await fetchNotifications());
      setError(null);
    } catch (e) {
      setError(e instanceof ApiError ? e.code : "UNKNOWN");
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      void load();
    }, [load]),
  );

  const refresh = () => {
    setRefreshing(true);
    load().finally(() => setRefreshing(false));
  };

  /** Marks one read at once on screen, then tells the server. */
  const open = (item: NotificationItem) => {
    if (item.read) return;
    setData((d) =>
      d && {
        unreadCount: Math.max(0, d.unreadCount - 1),
        items: d.items.map((n) => (n.notificationId === item.notificationId ? { ...n, read: true } : n)),
      },
    );
    markNotificationRead(item.notificationId).catch(() => void load());
  };

  const unread = data?.unreadCount ?? 0;

  useLayoutEffect(() => {
    navigation.setOptions({
      headerRight: () =>
        unread > 0 ? (
          <Pressable
            accessibilityRole="button"
            hitSlop={8}
            onPress={() => {
              setData((d) => d && { unreadCount: 0, items: d.items.map((n) => ({ ...n, read: true })) });
              markAllNotificationsRead().catch(() => void load());
            }}
          >
            <Text style={styles.markAll}>{t("notif.markAll")}</Text>
          </Pressable>
        ) : null,
    });
  }, [navigation, unread, t, load]);

  if (!data && error) return <ErrorBox code={error} onRetry={() => void load()} />;
  if (!data) return <LoadingView />;

  return (
    <FlatList
      style={styles.screen}
      contentContainerStyle={styles.content}
      data={data.items}
      keyExtractor={(n) => String(n.notificationId)}
      refreshControl={<RefreshControl refreshing={refreshing} onRefresh={refresh} />}
      ListHeaderComponent={
        data.items.length > 0 ? (
          <Text style={styles.summary}>
            {unread > 0 ? t("notif.unread").replace("{n}", String(unread)) : t("notif.allRead")}
          </Text>
        ) : undefined
      }
      ListEmptyComponent={
        <View style={styles.empty}>
          <Ionicons name="notifications-off-outline" size={44} color={colors.disabledText} />
          <Text style={styles.emptyTitle}>{t("notif.empty")}</Text>
          <Text style={styles.emptyHint}>{t("notif.emptyHint")}</Text>
        </View>
      }
      renderItem={({ item }) => {
        const kind = kindOf(item.notificationType);
        return (
          <Pressable
            accessibilityRole="button"
            onPress={() => open(item)}
            style={[styles.item, !item.read && styles.itemUnread]}
          >
            <View style={[styles.icon, { backgroundColor: kind.soft }]}>
              <Ionicons name={kind.icon} size={22} color={kind.color} />
            </View>
            <View style={styles.body}>
              <Text style={[styles.title, !item.read && styles.titleUnread]}>{item.title}</Text>
              {item.content ? <Text style={styles.text}>{item.content}</Text> : null}
            </View>
            {!item.read && <View style={styles.dot} />}
          </Pressable>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.background },
  content: { padding: 16, gap: 10, flexGrow: 1 },
  summary: { fontSize: 14, color: colors.textMuted, marginBottom: 2 },
  markAll: { color: colors.primary, fontSize: 15, fontWeight: "700", paddingHorizontal: 4 },
  item: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 12,
    padding: 14,
    borderRadius: radius.lg,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.border,
  },
  itemUnread: { borderColor: colors.primary, backgroundColor: "#F7FAFF" },
  icon: { width: 42, height: 42, borderRadius: 21, alignItems: "center", justifyContent: "center" },
  body: { flex: 1, gap: 4 },
  title: { fontSize: 16, color: colors.text, fontWeight: "600" },
  titleUnread: { fontWeight: "800" },
  text: { fontSize: 14, lineHeight: 20, color: colors.textMuted },
  dot: { width: 10, height: 10, borderRadius: 5, backgroundColor: colors.danger, marginTop: 6 },
  empty: { flex: 1, alignItems: "center", justifyContent: "center", gap: 8, paddingHorizontal: 24, paddingTop: 80 },
  emptyTitle: { fontSize: 17, fontWeight: "700", color: colors.text },
  emptyHint: { fontSize: 14, lineHeight: 20, color: colors.textMuted, textAlign: "center" },
});

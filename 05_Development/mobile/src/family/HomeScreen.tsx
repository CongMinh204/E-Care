import { useEffect, useMemo, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View } from "react-native";
import { Ionicons } from "@expo/vector-icons";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  fetchDashboard,
  type Dashboard,
  type Metric,
  type MinuteSample,
} from "../api/common/watch";
import { useAuth } from "../auth/auth-context";
import { usePolling } from "../components/usePolling";
import { useRecentHeartRate, getHrStats } from "../components/useRecentHeartRate";
import { useI18n } from "../i18n/context";
import { LogoutButton } from "../components/LogoutButton";
import { C } from "../components/vitalsTheme";
import { Card } from "../components/Card";
import Badge from "../components/Badge";

const PURPLE = "#6B4FC8";
const MAX_HISTORY_ITEMS = 30;
const PREVIEW_LIMIT = 5;
const MEASURE_DURATION_SEC = 30;

const userInitials = (name: string) =>
  name
    .trim()
    .split(/\s+/)
    .filter(Boolean)
    .slice(-2)
    .map((w) => w.charAt(0))
    .join("")
    .toUpperCase();

const hhmm = (t: number | string) =>
  new Date(t).toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
  });

const formatHistoryTime = (t: number | string) => {
  const d = new Date(t);
  const dd = String(d.getDate()).padStart(2, "0");
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const time = d.toLocaleTimeString("vi-VN", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
  return `${dd}/${mm} ${time}`;
};

function MetricCard({
  icon,
  title,
  unit,
  m,
  color,
  measuring,
  badgeLabel,
  badgeStatus,
}: {
  icon: any;
  title: string;
  unit: string;
  m?: Metric;
  color: string;
  measuring: boolean;
  badgeLabel?: string;
  badgeStatus?: any;
}) {
  const has = !!m && m.value > 0;
  const resolvedLabel = has
    ? undefined
    : (badgeLabel ?? (measuring ? "Đang đo chỉ số" : "Chưa có dữ liệu"));
  const resolvedStatus = has
    ? (m?.status ?? "NONE")
    : (badgeStatus ?? "NONE");

  return (
    <Card style={{ flex: 1, padding: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Ionicons name={icon} size={16} color={color} />
        <Text style={{ color: C.sub, fontWeight: "600", fontSize: 13 }}>
          {title}
        </Text>
      </View>
      <View
        style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 4 }}
      >
        <Text style={{ fontSize: 26, fontWeight: "800", color: C.text }}>
          {has ? m!.value : "--"}
        </Text>
        <Text
          style={{ color: C.sub, marginBottom: 4, marginLeft: 4, fontSize: 12 }}
        >
          {unit}
        </Text>
      </View>
      <View style={{ marginTop: 6 }}>
        <Badge status={resolvedStatus} label={resolvedLabel} />
      </View>
    </Card>
  );
}

function FallCard({ d }: { d?: Dashboard | null }) {
  const online = !!d?.online;
  const status = !online
    ? "NONE"
    : d!.fall || d!.sos
      ? "CRITICAL"
      : d!.help
        ? "WARNING"
        : "NORMAL";
  const label = !online
    ? "Chưa có dữ liệu"
    : d!.fall
      ? "Phát hiện té ngã"
      : d!.sos
        ? "Đang SOS"
        : d!.help
          ? "Cần hỗ trợ"
          : "An toàn";
  const big = !online ? "--" : d!.fall ? "Đã ngã!" : d!.sos ? "SOS" : "Ổn định";
  const color =
    status === "CRITICAL" ? C.red : status === "WARNING" ? C.amber : C.green;
  return (
    <Card style={{ flex: 1, padding: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Ionicons name="warning-outline" size={16} color={color} />
        <Text style={{ color: C.sub, fontWeight: "600", fontSize: 13 }}>
          Té ngã
        </Text>
      </View>
      <Text
        style={{ fontSize: 22, fontWeight: "800", color: C.text, marginTop: 4 }}
      >
        {big}
      </Text>
      <View style={{ marginTop: 6 }}>
        <Badge status={status} label={label} />
      </View>
    </Card>
  );
}

function AccelCard({ d }: { d?: Dashboard | null }) {
  const has = !!d?.online;
  return (
    <Card style={{ flex: 1, padding: 12 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Ionicons name="speedometer-outline" size={16} color={PURPLE} />
        <Text style={{ color: C.sub, fontWeight: "600", fontSize: 13 }}>
          Gia tốc
        </Text>
      </View>
      <View
        style={{ flexDirection: "row", alignItems: "flex-end", marginTop: 4 }}
      >
        <Text style={{ fontSize: 26, fontWeight: "800", color: C.text }}>
          {has ? d!.accel.g.toFixed(2) : "--"}
        </Text>
        <Text
          style={{ color: C.sub, marginBottom: 4, marginLeft: 4, fontSize: 12 }}
        >
          g
        </Text>
      </View>
      <View style={{ marginTop: 6 }}>
        <Badge
          status={has ? "NORMAL" : "NONE"}
          label={has ? `Đỉnh ${d!.accel.max.toFixed(1)} g` : "Chưa có dữ liệu"}
        />
      </View>
    </Card>
  );
}

function RecentHeartRateSection({ samples }: { samples: MinuteSample[] }) {
  const [expanded, setExpanded] = useState(false);

  const cappedSamples = useMemo(
    () => samples.slice(-MAX_HISTORY_ITEMS),
    [samples],
  );

  const { min: minHr, max: maxHr, avg: avgHr } = useMemo(
    () => getHrStats(cappedSamples.map((s) => s.bpm)),
    [cappedSamples],
  );

  const allReversed = useMemo(
    () => [...cappedSamples].reverse(),
    [cappedSamples],
  );
  const visibleRows = expanded
    ? allReversed
    : allReversed.slice(0, PREVIEW_LIMIT);
  const hasMore = allReversed.length > PREVIEW_LIMIT;

  return (
    <Card style={{ padding: 14 }}>
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "center",
        }}
      >
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <Ionicons name="pulse" size={18} color={C.red} />
          <Text style={{ fontSize: 16, fontWeight: "800", color: C.text }}>
            Nhịp tim 1 phút gần nhất
          </Text>
        </View>
        <Text style={{ color: C.sub, fontSize: 12 }}>
          {cappedSamples.length}/{MAX_HISTORY_ITEMS}
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          marginTop: 10,
          marginBottom: 10,
        }}
      >
        <Text style={{ fontSize: 13, fontWeight: "700", color: C.text }}>
          Thấp nhất:{" "}
          <Text style={{ color: C.blue, fontWeight: "800" }}>
            {minHr !== null ? `${minHr} bpm` : "--"}
          </Text>
        </Text>
        <Text style={{ fontSize: 13, fontWeight: "700", color: C.text }}>
          Cao nhất:{" "}
          <Text style={{ color: C.red, fontWeight: "800" }}>
            {maxHr !== null ? `${maxHr} bpm` : "--"}
          </Text>
        </Text>
        <Text style={{ fontSize: 13, fontWeight: "700", color: C.text }}>
          Trung bình:{" "}
          <Text style={{ color: C.text, fontWeight: "800" }}>
            {avgHr !== null ? `${avgHr} bpm` : "--"}
          </Text>
        </Text>
      </View>

      <View
        style={{
          flexDirection: "row",
          backgroundColor: C.bg,
          paddingVertical: 7,
          paddingHorizontal: 8,
          borderRadius: 8,
        }}
      >
        <Text
          style={{ flex: 1.4, color: C.sub, fontWeight: "700", fontSize: 11 }}
        >
          THỜI ĐIỂM
        </Text>
        <Text
          style={{ flex: 1, color: C.sub, fontWeight: "700", fontSize: 11 }}
        >
          NHỊP TIM
        </Text>
        <Text
          style={{
            flex: 0.8,
            color: C.sub,
            fontWeight: "700",
            fontSize: 11,
            textAlign: "right",
          }}
        >
          SPO₂
        </Text>
      </View>

      {visibleRows.length === 0 ? (
        <Text style={{ color: C.sub, fontSize: 13, paddingVertical: 10 }}>
          Chưa có lịch sử đo nào được ghi nhận.
        </Text>
      ) : (
        visibleRows.map((item, idx) => {
          const hrWarn = item.bpm > 120 || item.bpm < 50;
          const spo2Warn = item.spo2 > 0 && item.spo2 < 90;
          return (
            <View
              key={`${item.t}-${idx}`}
              style={{
                flexDirection: "row",
                alignItems: "center",
                paddingVertical: 9,
                paddingHorizontal: 8,
                borderTopWidth: idx === 0 ? 0 : 1,
                borderColor: C.line,
              }}
            >
              <Text style={{ flex: 1.4, color: C.text, fontSize: 13 }}>
                {formatHistoryTime(item.t)}
              </Text>
              <Text
                style={{
                  flex: 1,
                  color: hrWarn ? C.red : C.text,
                  fontWeight: "700",
                  fontSize: 13,
                }}
              >
                {item.bpm} bpm
              </Text>
              <Text
                style={{
                  flex: 0.8,
                  color: spo2Warn ? C.red : C.text,
                  fontWeight: item.spo2 > 0 ? "600" : "400",
                  fontSize: 13,
                  textAlign: "right",
                }}
              >
                {item.spo2 > 0 ? `${item.spo2} %` : "--"}
              </Text>
            </View>
          );
        })
      )}

      {hasMore && (
        <TouchableOpacity
          onPress={() => setExpanded((prev) => !prev)}
          activeOpacity={0.75}
          style={{
            marginTop: 10,
            paddingVertical: 8,
            alignItems: "center",
            borderTopWidth: 1,
            borderColor: C.line,
          }}
        >
          <Text style={{ color: C.blue, fontWeight: "700", fontSize: 13 }}>
            {expanded
              ? "Thu gọn"
              : `Xem thêm (${allReversed.length - PREVIEW_LIMIT} bản ghi)`}
          </Text>
        </TouchableOpacity>
      )}
    </Card>
  );
}

export default function HomeScreen({ navigation }: any) {
  const { t } = useI18n();
  const { user } = useAuth();
  const { data: d, error } = usePolling(fetchDashboard, 3000);
  const updated = d?.updatedAt ? hhmm(d.updatedAt) : "--:--";

  const hasHrData = !!(d?.heartRate && d.heartRate.value > 0);
  const hasSpo2Data = !!(d?.spo2 && d.spo2.value > 0);
  const fingerDetected = !!(d?.online && d?.fingerOn);

  const [countdownStartMs, setCountdownStartMs] = useState<number | null>(null);
  const [secondsLeft, setSecondsLeft] = useState<number>(MEASURE_DURATION_SEC);

  useEffect(() => {
    if (fingerDetected) {
      if (countdownStartMs === null) {
        setCountdownStartMs(Date.now());
        setSecondsLeft(MEASURE_DURATION_SEC);
      }
    } else {
      setCountdownStartMs(null);
      setSecondsLeft(MEASURE_DURATION_SEC);
    }
  }, [fingerDetected, countdownStartMs]);

  useEffect(() => {
    if (!fingerDetected || countdownStartMs === null) {
      return;
    }

    const tick = () => {
      const elapsedSec = Math.floor((Date.now() - countdownStartMs) / 1000);
      setSecondsLeft(Math.max(0, MEASURE_DURATION_SEC - elapsedSec));
    };

    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [fingerDetected, countdownStartMs]);

  const hrBadgeLabel =
    !hasHrData && fingerDetected
      ? `Đang đo chỉ số (${secondsLeft}s)`
      : undefined;
  const hrBadgeStatus = !hasHrData && fingerDetected ? "NORMAL" : undefined;

  const spo2Measuring = fingerDetected && !hasSpo2Data;
  const spo2BadgeLabel = spo2Measuring ? "Giữ tay ổn định" : undefined;
  const spo2BadgeStatus = spo2Measuring ? "NORMAL" : undefined;

  const { samples1m } = useRecentHeartRate(d);

  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <SafeAreaView edges={["top"]} style={{ backgroundColor: C.blue }}>
        <View
          style={{
            flexDirection: "row",
            alignItems: "center",
            padding: 16,
            gap: 12,
          }}
        >
          <View
            style={{
              width: 52,
              height: 52,
              borderRadius: 26,
              backgroundColor: "#fff",
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ color: C.blue, fontWeight: "800", fontSize: 18 }}>
              {userInitials(user?.fullName ?? "")}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={{ color: "#fff", fontSize: 20, fontWeight: "800" }}>
              {user?.fullName}
            </Text>
            <Text style={{ color: "#D6E3FF" }}>
              Theo dõi người thân của bạn
            </Text>
          </View>
          <TouchableOpacity
            onPress={() => navigation.navigate("Alerts")}
            style={{
              backgroundColor: "#3B74E0",
              padding: 12,
              borderRadius: 14,
            }}
          >
            <Ionicons name="notifications-outline" size={22} color="#fff" />
            {!!d?.openAlertCount && (
              <View
                style={{
                  position: "absolute",
                  top: 8,
                  right: 8,
                  width: 9,
                  height: 9,
                  borderRadius: 5,
                  backgroundColor: "#FF5A4F",
                }}
              />
            )}
          </TouchableOpacity>
          <LogoutButton />
        </View>
      </SafeAreaView>

      <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
        <Card style={{ padding: 12 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <View
              style={{
                width: 46,
                height: 46,
                borderRadius: 23,
                backgroundColor: C.blueSoft,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: C.blue, fontWeight: "800" }}>
                {d?.patient.initials ?? "--"}
              </Text>
            </View>
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 17, fontWeight: "800", color: C.text }}>
                {d?.patient.name ?? "..."}
              </Text>
              <Text style={{ color: C.sub, fontSize: 13 }}>
                {d
                  ? `${d.patient.age !== null ? `${d.patient.age} tuổi · ` : ""}Đo lúc ${updated} từ đồng hồ`
                  : (error ?? "Đang tải...")}
              </Text>
            </View>
          </View>
          <View style={{ marginTop: 8 }}>
            <Badge
              status={d?.online ? "NORMAL" : "NONE"}
              label={
                error
                  ? error
                  : d?.online
                    ? "Đang theo dõi"
                    : "Đồng hồ ngoại tuyến"
              }
            />
          </View>
        </Card>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <MetricCard
            icon="pulse"
            title="Nhịp tim"
            unit="bpm"
            m={d?.heartRate}
            color={C.red}
            measuring={fingerDetected}
            badgeLabel={hrBadgeLabel}
            badgeStatus={hrBadgeStatus}
          />
          <MetricCard
            icon="water-outline"
            title="SpO₂"
            unit="%"
            m={d?.spo2}
            color={C.green}
            measuring={spo2Measuring}
            badgeLabel={spo2BadgeLabel}
            badgeStatus={spo2BadgeStatus}
          />
        </View>

        <View style={{ flexDirection: "row", gap: 10 }}>
          <FallCard d={d} />
          <AccelCard d={d} />
        </View>

        <RecentHeartRateSection samples={samples1m} />

        {d?.openAlert && (
          <TouchableOpacity
            onPress={() => navigation.navigate("Alerts")}
            activeOpacity={0.8}
          >
            <View
              style={{
                backgroundColor: C.redSoft,
                borderRadius: 16,
                padding: 14,
                flexDirection: "row",
                alignItems: "center",
                gap: 12,
              }}
            >
              <Ionicons name="warning-outline" size={22} color={C.red} />
              <View style={{ flex: 1 }}>
                <Text style={{ color: C.red, fontWeight: "800", fontSize: 15 }}>
                  {d.openAlertCount} cảnh báo đang mở
                </Text>
                <Text style={{ color: C.red, fontSize: 13 }}>
                  {d.openAlert.title} lúc {hhmm(d.openAlert.createdAt)}
                </Text>
              </View>
              <Ionicons name="chevron-forward" size={20} color={C.red} />
            </View>
          </TouchableOpacity>
        )}

        <TouchableOpacity
          onPress={() => navigation.navigate("Appointments")}
          activeOpacity={0.8}
        >
          <Card
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              padding: 14,
            }}
          >
            <Ionicons name="calendar-outline" size={22} color={C.blue} />
            <View style={{ flex: 1 }}>
              <Text style={{ fontSize: 15, fontWeight: "800", color: C.text }}>
                {t("home.appointmentsShortcut")}
              </Text>
              <Text style={{ color: C.sub, fontSize: 13 }}>
                {t("home.appointmentsShortcutHint")}
              </Text>
            </View>
            <Ionicons name="chevron-forward" size={20} color={C.sub} />
          </Card>
        </TouchableOpacity>
      </ScrollView>
    </View>
  );
}
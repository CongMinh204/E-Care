package com.ecare.backend.service;

import org.springframework.stereotype.Component;

import com.ecare.backend.dto.live.LiveAlert;
import com.ecare.backend.dto.live.LiveVitals;

import java.time.Instant;
import java.util.*;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicLong;

@Component
public class LiveStore {
    public record Sample(long t, int bpm, int spo2) {}

    private static final long SAMPLE_EVERY_MS = 30_000;          // one point every 30 s (24h chart)
    private static final int MAX_SAMPLES = 2880;                 // = 24 hours
    private static final int MAX_RECENT_SAMPLES = 30;            // 30 latest readings, kept even when finger is off
    private static final long RECENT_SAMPLE_EVERY_MS = 2_000;    // up to 1 sample / 2 sec while measuring

    private volatile LiveVitals latest;
    private final Deque<Sample> history = new ArrayDeque<>();
    private final Deque<Sample> recentHistory = new ArrayDeque<>();
    private final List<LiveAlert> alerts = new CopyOnWriteArrayList<>();
    private final AtomicLong seq = new AtomicLong(1);
    private long lastSampleAt = 0;
    private long lastRecentSampleAt = 0;
    private int hrHighCount = 0, spo2LowCount = 0;

    public LiveVitals latest() { return latest; }
    public List<LiveAlert> alerts() {
        List<LiveAlert> l = new ArrayList<>(alerts);
        l.sort(Comparator.comparing((LiveAlert a) -> a.createdAt).reversed());
        return l;
    }
    public synchronized List<Sample> history() { return new ArrayList<>(history); }

    /** Returns up to the 30 most recent readings; never prunes by elapsed time when finger is removed. */
    public synchronized List<Sample> lastMinuteHistory() {
        return new ArrayList<>(recentHistory);
    }

    public synchronized void onData(LiveVitals v) {
        latest = v;
        long now = v.receivedAt();

        boolean valid = v.finger() && v.bpm() > 0 && v.spo2() > 0;
        if (!valid) {
            hrHighCount = 0;
            spo2LowCount = 0;
            return;
        }

        if (now - lastRecentSampleAt >= RECENT_SAMPLE_EVERY_MS) {
            lastRecentSampleAt = now;
            recentHistory.addLast(new Sample(now, v.bpm(), v.spo2()));
            while (recentHistory.size() > MAX_RECENT_SAMPLES) {
                recentHistory.removeFirst();
            }
        }

        if (now - lastSampleAt >= SAMPLE_EVERY_MS) {
            lastSampleAt = now;
            history.addLast(new Sample(now, v.bpm(), v.spo2()));
            if (history.size() > MAX_SAMPLES) history.removeFirst();
        }

        // The board sends every 300 ms, so 10 readings in a row are about 3 seconds
        hrHighCount = v.bpm() > 120 ? hrHighCount + 1 : 0;
        spo2LowCount = v.spo2() < 94 ? spo2LowCount + 1 : 0;

        if (hrHighCount >= 10)
            raise("HEART_RATE_HIGH", "Nhịp tim cao bất thường", "CRITICAL",
                  "Nhịp tim " + v.bpm() + " bpm, vượt ngưỡng nguy hiểm 120 bpm.");
        if (spo2LowCount >= 10)
            raise("SPO2_LOW", "SpO₂ thấp " + v.spo2() + "%", "WARNING",
                  "SpO₂ " + v.spo2() + "% thấp hơn ngưỡng an toàn 94%.");
    }

    public void onEvent(String event) {
        switch (event) {
            case "FALL_DETECTED" -> raise("FALL", "Té ngã", "CRITICAL", "Cảm biến phát hiện té ngã.");
            case "SOS_ON" -> raise("SOS", "Nút SOS được bấm", "CRITICAL", "Người dùng bấm SOS 3 lần.");
            case "SOS_ON_VITALS" -> raise("SOS", "SOS tự động", "CRITICAL", "Chỉ số bất thường kéo dài 15 phút.");
            case "SOS_OFF", "FALL_CLEARED" -> resolveOpen(event.equals("SOS_OFF") ? "SOS" : "FALL");
            default -> { }
        }
    }

    private void raise(String type, String title, String severity, String msg) {
        boolean exists = alerts.stream().anyMatch(a -> a.type.equals(type) && a.status.equals("OPEN"));
        if (exists) return;
        LiveAlert a = new LiveAlert();
        a.id = seq.getAndIncrement();
        a.type = type; a.title = title; a.severity = severity; a.message = msg;
        a.status = "OPEN"; a.createdAt = Instant.now();
        alerts.add(a);
    }

    private void resolveOpen(String type) {
        alerts.stream().filter(a -> a.type.equals(type) && !a.status.equals("RESOLVED"))
              .forEach(a -> a.status = "RESOLVED");
    }

    /** UC-41: the doctor resolves an open or acknowledged alert with a note. */
    public boolean resolve(long id, String note) {
        return alerts.stream().filter(a -> a.id == id && !a.status.equals("RESOLVED"))
                .findFirst().map(a -> { a.status = "RESOLVED"; a.note = note; return true; }).orElse(false);
    }

    public boolean acknowledge(long id) {
        return alerts.stream().filter(a -> a.id == id && a.status.equals("OPEN"))
                .findFirst().map(a -> { a.status = "ACKNOWLEDGED"; return true; }).orElse(false);
    }
}
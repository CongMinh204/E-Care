package com.ecare.backend.service;

import org.springframework.stereotype.Component;

import com.ecare.backend.dto.live.LiveVitals;

import java.time.LocalDateTime;
import java.util.*;

@Component
public class LiveStore {
    public record Sample(long t, int bpm, int spo2) {}
    public record Assignment(Integer deviceId, Integer patientId, LocalDateTime assignedAt) {}

    private static final long SAMPLE_EVERY_MS = 30_000;          // one point every 30 s (24h chart)
    private static final int MAX_SAMPLES = 2880;                 // = 24 hours
    private static final int MAX_RECENT_SAMPLES = 30;            // 30 latest readings, kept even when finger is off
    private static final long RECENT_SAMPLE_EVERY_MS = 2_000;    // up to 1 sample / 2 sec while measuring

    private Assignment assignment;
    private LiveVitals latest;
    private final Deque<Sample> history = new ArrayDeque<>();
    private final Deque<Sample> recentHistory = new ArrayDeque<>();
    private long lastSampleAt = 0;
    private long lastRecentSampleAt = 0;
    public synchronized LiveVitals latest(Assignment assignment) {
        return Objects.equals(this.assignment, assignment) ? latest : null;
    }
    public synchronized List<Sample> history(Assignment assignment) {
        return Objects.equals(this.assignment, assignment) ? new ArrayList<>(history) : List.of();
    }

    /** Returns up to the 30 most recent readings; never prunes by elapsed time when finger is removed. */
    public synchronized List<Sample> lastMinuteHistory(Assignment assignment) {
        return Objects.equals(this.assignment, assignment) ? new ArrayList<>(recentHistory) : List.of();
    }

    public synchronized void clear() {
        assignment = null;
        latest = null;
        history.clear();
        recentHistory.clear();
        lastSampleAt = 0;
        lastRecentSampleAt = 0;
    }

    public synchronized void onData(Assignment assignment, LiveVitals v) {
        if (!Objects.equals(this.assignment, assignment)) clear();
        this.assignment = assignment;
        latest = v;
        long now = v.receivedAt();

        boolean valid = v.finger() && v.bpm() > 0 && v.spo2() > 0;
        if (!valid) {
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
    }
}

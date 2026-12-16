package com.ecare.backend.service;

import com.ecare.backend.dto.live.LiveAlert;
import com.ecare.backend.dto.live.LiveVitals;
import com.ecare.backend.dto.threshold.WatchThresholds;
import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.AlertCodes;
import com.ecare.backend.entity.Device;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.AlertThresholdRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import jakarta.annotation.PreDestroy;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.Executors;

/**
 * Data of the watch board: the latest reading in memory, readings and alerts in SQL.
 * Only an Active device with an assigned patient is used (BR-20).
 */
@Component
public class LiveStore {
    public record Sample(long t, int bpm, int spo2) {}

    private static final Logger log = LoggerFactory.getLogger(LiveStore.class);

    private static final long TWENTY_FOUR_HOURS_MS = 24 * 3600_000L;
    private static final int MAX_RECENT_SAMPLES = 30;
    private static final long RECENT_SAMPLE_EVERY_MS = 2_000;
    /** Consecutive abnormal samples before an alert is raised. */
    static final int SUSTAINED_SAMPLES = 8;
    /** How often the thresholds are read again, so a change made elsewhere is picked up. */
    private static final long THRESHOLDS_REFRESH_MS = 30_000;

    private final VitalReadingRepository vitalReadingRepository;
    private final DeviceRepository deviceRepository;
    private final AlertRepository alertRepository;
    private final WatchAlertWriter alertWriter;
    private final AlertThresholdRepository thresholdRepository;
    private final String deviceUid;

    private final ExecutorService dbExecutor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "vital-db-writer");
        t.setDaemon(true);
        return t;
    });

    private volatile LiveVitals latestVitals;
    private long lastRecentDbPersistAt = 0;
    private int hrLowCount = 0, hrHighCount = 0, spo2LowCount = 0;
    /** Thresholds of the device's patient: personal ones set by the doctor, else the defaults (BR-10). */
    private volatile WatchThresholds thresholds = WatchThresholds.DEFAULTS;
    private long thresholdsCheckedAt = Long.MIN_VALUE / 2;

    /** Memory-only store (unit tests). */
    public LiveStore() {
        this(null, null, null, null, null, "");
    }

    /** Store without personal thresholds: the defaults always apply (tests). */
    public LiveStore(
            VitalReadingRepository vitalReadingRepository,
            DeviceRepository deviceRepository,
            AlertRepository alertRepository,
            WatchAlertWriter alertWriter,
            String deviceUid) {
        this(vitalReadingRepository, deviceRepository, alertRepository, alertWriter, null, deviceUid);
    }

    @Autowired
    public LiveStore(
            VitalReadingRepository vitalReadingRepository,
            DeviceRepository deviceRepository,
            AlertRepository alertRepository,
            WatchAlertWriter alertWriter,
            AlertThresholdRepository thresholdRepository,
            @Value("${ecare.serial.device-uid:${ECARE_SERIAL_DEVICE_UID:}}") String deviceUid) {
        this.vitalReadingRepository = vitalReadingRepository;
        this.deviceRepository = deviceRepository;
        this.alertRepository = alertRepository;
        this.alertWriter = alertWriter;
        this.thresholdRepository = thresholdRepository;
        this.deviceUid = deviceUid;
    }

    /** Thresholds now used to judge the readings. */
    public WatchThresholds thresholds() {
        return thresholds;
    }

    /** Reads the patient's thresholds again in the background (after the doctor saved them). */
    public void reloadThresholds() {
        if (thresholdRepository == null) return;
        runInBackground("load alert thresholds", () -> thresholds = currentDevice()
                .map(dev -> WatchThresholds.from(thresholdRepository.findByPatientPatientId(
                        dev.getPatient().getPatientId())))
                .orElse(WatchThresholds.DEFAULTS));
    }

    @PreDestroy
    void shutdownExecutor() {
        dbExecutor.shutdown();
    }

    /** The board's device, only when it is Active and assigned to a patient. */
    private Optional<Device> currentDevice() {
        if (deviceRepository == null || deviceUid == null || deviceUid.isBlank()) {
            return Optional.empty();
        }
        return deviceRepository.findByDeviceUid(deviceUid)
                .filter(d -> "Active".equals(d.getStatus()))
                .filter(d -> d.getId() != null && d.getPatient() != null && d.getPatient().getPatientId() != null);
    }

    public LiveVitals latest() {
        return latestVitals;
    }

    public Optional<Sample> latestSampleFromDb() {
        if (vitalReadingRepository == null) return Optional.empty();
        return currentDevice().flatMap(dev -> {
            List<VitalReading> rows = vitalReadingRepository.findLatestByDevice(
                    dev.getId(), dev.getPatient().getPatientId(), PageRequest.of(0, 1));
            return rows.isEmpty() ? Optional.<Sample>empty() : toSample(rows.get(0));
        });
    }

    /** Saved watch alerts (vital signs, fall, SOS) of the device's patient, newest first. */
    public List<LiveAlert> alerts() {
        if (alertRepository == null) return List.of();
        return currentDevice()
                .map(dev -> alertRepository.findWatchAlerts(dev.getPatient().getPatientId()))
                .orElse(List.of())
                .stream()
                .map(LiveStore::toLiveAlert)
                .toList();
    }

    static LiveAlert toLiveAlert(Alert entity) {
        LiveAlert a = new LiveAlert();
        a.id = entity.getId() != null ? entity.getId() : 0L;
        // The apps show FALL, SOS or the measured value (HEART_RATE, SPO2, ...).
        a.type = AlertCodes.TYPE_VITAL_SIGN.equals(entity.getAlertType()) && entity.getVitalType() != null
                ? entity.getVitalType()
                : entity.getAlertType();
        a.title = entity.getTitle();
        a.severity = entity.getSeverity();
        a.message = entity.getMessage();
        a.status = entity.getState();
        a.createdAt = entity.getTriggeredAt() != null
                ? entity.getTriggeredAt().atZone(AppointmentService.CLINIC_ZONE).toInstant()
                : Instant.now();
        a.note = entity.getResolutionNote();
        return a;
    }

    public List<Sample> history() {
        return readSamplesSince(System.currentTimeMillis() - TWENTY_FOUR_HOURS_MS, Integer.MAX_VALUE);
    }

    public List<Sample> lastMinuteHistory() {
        return readSamplesSince(System.currentTimeMillis() - TWENTY_FOUR_HOURS_MS, MAX_RECENT_SAMPLES);
    }

    private List<Sample> readSamplesSince(long cutoffMs, int limit) {
        if (vitalReadingRepository == null) return List.of();
        LocalDateTime cutoff = Instant.ofEpochMilli(cutoffMs).atZone(ZoneId.systemDefault()).toLocalDateTime();
        List<VitalReading> rows = currentDevice()
                .map(dev -> vitalReadingRepository.findHistoryByDevice(
                        dev.getId(), dev.getPatient().getPatientId(), cutoff))
                .orElse(List.of());
        List<Sample> result = new ArrayList<>();
        for (VitalReading r : rows) {
            toSample(r).ifPresent(result::add);
        }
        if (result.size() > limit) {
            return new ArrayList<>(result.subList(result.size() - limit, result.size()));
        }
        return result;
    }

    private static Optional<Sample> toSample(VitalReading r) {
        if (r.getMeasuredAt() == null || r.getHeartRate() == null || r.getSpo2() == null) {
            return Optional.empty();
        }
        long epochMs = r.getMeasuredAt().atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
        return Optional.of(new Sample(epochMs, r.getHeartRate(), r.getSpo2().intValue()));
    }

    public synchronized void onData(LiveVitals v) {
        latestVitals = v;
        long now = v.receivedAt();

        boolean valid = v.finger() && v.bpm() > 0 && v.spo2() > 0;
        if (!valid) {
            hrLowCount = 0;
            hrHighCount = 0;
            spo2LowCount = 0;
            return;
        }

        if (now - lastRecentDbPersistAt >= RECENT_SAMPLE_EVERY_MS) {
            lastRecentDbPersistAt = now;
            persistSampleAsync(now, v.bpm(), v.spo2());
        }

        if (now - thresholdsCheckedAt >= THRESHOLDS_REFRESH_MS) {
            thresholdsCheckedAt = now;
            reloadThresholds();
        }
        WatchThresholds limits = thresholds;
        String heartRange = limits.heartRateLow() + "-" + limits.heartRateHigh() + " bpm";
        hrLowCount = v.bpm() < limits.heartRateLow() ? hrLowCount + 1 : 0;
        hrHighCount = v.bpm() > limits.heartRateHigh() ? hrHighCount + 1 : 0;
        spo2LowCount = v.spo2() < limits.spo2Low() ? spo2LowCount + 1 : 0;

        // Raise once when the value has stayed abnormal long enough, not on every later sample.
        if (hrLowCount == SUSTAINED_SAMPLES)
            raise(AlertCodes.TYPE_VITAL_SIGN, AlertCodes.VITAL_HEART_RATE, "Nhịp tim thấp bất thường",
                  AlertCodes.SEVERITY_WARNING,
                  "Nhịp tim " + v.bpm() + " bpm, thấp hơn ngưỡng bình thường (" + heartRange + ").");
        if (hrHighCount == SUSTAINED_SAMPLES)
            raise(AlertCodes.TYPE_VITAL_SIGN, AlertCodes.VITAL_HEART_RATE, "Nhịp tim cao bất thường",
                  AlertCodes.SEVERITY_WARNING,
                  "Nhịp tim " + v.bpm() + " bpm, cao hơn ngưỡng bình thường (" + heartRange + ").");
        if (spo2LowCount == SUSTAINED_SAMPLES)
            raise(AlertCodes.TYPE_VITAL_SIGN, AlertCodes.VITAL_SPO2, "SpO₂ thấp " + v.spo2() + "%",
                  AlertCodes.SEVERITY_WARNING,
                  "SpO₂ " + v.spo2() + "% thấp hơn ngưỡng bình thường (từ " + limits.spo2Low() + "% trở lên).");
    }

    private void persistSampleAsync(long epochMs, int bpm, int spo2) {
        if (vitalReadingRepository == null) return;
        runInBackground("save vital reading", () -> currentDevice().ifPresent(dev -> {
            VitalReading reading = new VitalReading();
            reading.setPatient(dev.getPatient());
            reading.setDevice(dev);
            reading.setHeartRate(bpm);
            reading.setSpo2(BigDecimal.valueOf(spo2));
            reading.setIsSimulated(false);
            reading.setMeasuredAt(Instant.ofEpochMilli(epochMs).atZone(ZoneId.systemDefault()).toLocalDateTime());
            vitalReadingRepository.save(reading);
        }));
    }

    public void onEvent(String event) {
        switch (event) {
            case "FALL_DETECTED" -> raise(AlertCodes.TYPE_FALL, null, "Té ngã", AlertCodes.SEVERITY_CRITICAL,
                    "Cảm biến phát hiện té ngã.");
            case "SOS_ON" -> raise(AlertCodes.TYPE_SOS, null, "Nút SOS được bấm", AlertCodes.SEVERITY_CRITICAL,
                    "Người dùng bấm SOS 3 lần hoặc té ngã kích hoạt SOS.");
            case "SOS_ON_VITALS" -> raise(AlertCodes.TYPE_SOS, null, "SOS tự động", AlertCodes.SEVERITY_CRITICAL,
                    "Chỉ số bất thường kéo dài 5 phút.");
            // The patient turned it off on the watch (team decision): close only that kind of alert.
            case "SOS_OFF" -> resolveFromWatch(AlertCodes.TYPE_SOS);
            case "FALL_CLEARED" -> resolveFromWatch(AlertCodes.TYPE_FALL);
            default -> { }
        }
    }

    private void raise(String alertType, String vitalType, String title, String severity, String message) {
        if (alertWriter == null) return;
        runInBackground("raise " + alertType + " alert", () -> currentDevice().ifPresent(dev ->
                alertWriter.raise(dev.getPatient().getPatientId(), alertType, vitalType, severity, title, message)));
    }

    private void resolveFromWatch(String alertType) {
        if (alertWriter == null) return;
        runInBackground("close " + alertType + " alert", () -> currentDevice().ifPresent(dev ->
                alertWriter.resolveFromWatch(dev.getPatient().getPatientId(), alertType)));
    }

    /** Database work off the serial thread; a failure is logged, never silently dropped. */
    private void runInBackground(String what, Runnable work) {
        dbExecutor.submit(() -> {
            try {
                work.run();
            } catch (RuntimeException e) {
                log.error("Watch board: could not {}", what, e);
            }
        });
    }
}

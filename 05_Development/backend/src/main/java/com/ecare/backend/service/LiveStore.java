package com.ecare.backend.service;

import com.ecare.backend.dto.live.LiveAlert;
import com.ecare.backend.dto.live.LiveVitals;
import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.Device;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import jakarta.annotation.PreDestroy;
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

@Component
public class LiveStore {
    public record Sample(long t, int bpm, int spo2) {}

    private static final long TWENTY_FOUR_HOURS_MS = 24 * 3600_000L;
    private static final int MAX_RECENT_SAMPLES = 30;
    private static final long RECENT_SAMPLE_EVERY_MS = 2_000;

    private final VitalReadingRepository vitalReadingRepository;
    private final DeviceRepository deviceRepository;
    private final AlertRepository alertRepository;
    private final String deviceUid;

    private final ExecutorService dbExecutor = Executors.newSingleThreadExecutor(r -> {
        Thread t = new Thread(r, "vital-db-writer");
        t.setDaemon(true);
        return t;
    });

    private volatile LiveVitals latestVitals;
    private long lastRecentDbPersistAt = 0;
    private int hrLowCount = 0, hrHighCount = 0, spo2LowCount = 0;

    public LiveStore() {
        this.vitalReadingRepository = null;
        this.deviceRepository = null;
        this.alertRepository = null;
        this.deviceUid = "";
    }

    @Autowired
    public LiveStore(
            VitalReadingRepository vitalReadingRepository,
            DeviceRepository deviceRepository,
            AlertRepository alertRepository,
            @Value("${ecare.serial.device-uid:${ECARE_SERIAL_DEVICE_UID:}}") String deviceUid) {
        this.vitalReadingRepository = vitalReadingRepository;
        this.deviceRepository = deviceRepository;
        this.alertRepository = alertRepository;
        this.deviceUid = deviceUid;
    }

    @PreDestroy
    void shutdownExecutor() {
        dbExecutor.shutdown();
    }

    private Optional<Device> currentDevice() {
        if (deviceRepository == null || deviceUid == null || deviceUid.isBlank()) {
            return Optional.empty();
        }
        return deviceRepository.findByDeviceUid(deviceUid);
    }

    public LiveVitals latest() {
        return latestVitals;
    }

    public Optional<Sample> latestSampleFromDb() {
        if (vitalReadingRepository == null) return Optional.empty();
        try {
            return currentDevice()
                    .filter(dev -> dev.getId() != null)
                    .flatMap(dev -> {
                        List<VitalReading> rows = vitalReadingRepository.findLatestByDevice(
                                dev.getId(), PageRequest.of(0, 1));
                        if (rows.isEmpty()) return Optional.empty();
                        VitalReading r = rows.get(0);
                        if (r.getMeasuredAt() == null || r.getHeartRate() == null || r.getSpo2() == null) {
                            return Optional.empty();
                        }
                        long epochMs = r.getMeasuredAt().atZone(ZoneId.systemDefault()).toInstant().toEpochMilli();
                        return Optional.of(new Sample(epochMs, r.getHeartRate(), r.getSpo2().intValue()));
                    });
        } catch (Exception ignored) {
            return Optional.empty();
        }
    }

    public List<LiveAlert> alerts() {
        if (alertRepository == null) return List.of();
        try {
            return currentDevice()
                    .map(Device::getPatient)
                    .filter(p -> p != null && p.getPatientId() != null)
                    .map(p -> alertRepository.findByPatientIdOrderByTriggeredAtDesc(p.getPatientId()))
                    .orElse(List.of())
                    .stream()
                    .map(this::toLiveAlert)
                    .toList();
        } catch (Exception ignored) {
            return List.of();
        }
    }

    private LiveAlert toLiveAlert(Alert entity) {
        LiveAlert a = new LiveAlert();
        a.id = entity.getId() != null ? entity.getId() : 0L;
        a.type = entity.getAlertType();
        a.title = entity.getTitle();
        a.severity = entity.getSeverity();
        a.message = entity.getMessage();
        a.status = entity.getState();
        a.createdAt = entity.getTriggeredAt() != null
                ? entity.getTriggeredAt().atZone(ZoneId.systemDefault()).toInstant()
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
        try {
            ZoneId zone = ZoneId.systemDefault();
            LocalDateTime cutoff = Instant.ofEpochMilli(cutoffMs).atZone(zone).toLocalDateTime();
            List<VitalReading> rows = currentDevice()
                    .filter(dev -> dev.getId() != null)
                    .map(dev -> vitalReadingRepository.findHistoryByDevice(dev.getId(), cutoff))
                    .orElse(List.of());

            List<Sample> result = new ArrayList<>();
            for (VitalReading r : rows) {
                if (r.getMeasuredAt() == null || r.getHeartRate() == null || r.getSpo2() == null) {
                    continue;
                }
                long epochMs = r.getMeasuredAt().atZone(zone).toInstant().toEpochMilli();
                result.add(new Sample(epochMs, r.getHeartRate(), r.getSpo2().intValue()));
            }
            if (result.size() > limit) {
                return new ArrayList<>(result.subList(result.size() - limit, result.size()));
            }
            return result;
        } catch (Exception ignored) {
            return List.of();
        }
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

        hrLowCount = v.bpm() < 60 ? hrLowCount + 1 : 0;
        hrHighCount = v.bpm() > 100 ? hrHighCount + 1 : 0;
        spo2LowCount = v.spo2() < 90 ? spo2LowCount + 1 : 0;

        if (hrLowCount >= 6)
            raise("HEART_RATE_LOW", "HEART_RATE", "Nhịp tim thấp bất thường", "WARNING",
                  "Nhịp tim " + v.bpm() + " bpm, thấp hơn ngưỡng bình thường (60-100 bpm).");
        if (hrHighCount >= 6)
            raise("HEART_RATE_HIGH", "HEART_RATE", "Nhịp tim cao bất thường", "CRITICAL",
                  "Nhịp tim " + v.bpm() + " bpm, cao hơn ngưỡng bình thường (60-100 bpm).");
        if (spo2LowCount >= 6)
            raise("SPO2_LOW", "SPO2", "SpO₂ thấp " + v.spo2() + "%", "WARNING",
                  "SpO₂ " + v.spo2() + "% thấp hơn ngưỡng bình thường (từ 90% trở lên).");
    }

    private void persistSampleAsync(long epochMs, int bpm, int spo2) {
        if (vitalReadingRepository == null) return;
        dbExecutor.submit(() -> {
            try {
                currentDevice().ifPresent(dev -> {
                    if (dev.getPatient() == null) return;
                    VitalReading reading = new VitalReading();
                    reading.setPatient(dev.getPatient());
                    reading.setDevice(dev);
                    reading.setHeartRate(bpm);
                    reading.setSpo2(BigDecimal.valueOf(spo2));
                    reading.setIsSimulated(false);
                    reading.setMeasuredAt(
                            Instant.ofEpochMilli(epochMs).atZone(ZoneId.systemDefault()).toLocalDateTime());
                    vitalReadingRepository.save(reading);
                });
            } catch (Exception ignored) {
            }
        });
    }

    public void onEvent(String event) {
        switch (event) {
            case "FALL_DETECTED" -> raise("FALL", null, "Té ngã", "CRITICAL", "Cảm biến phát hiện té ngã.");
            case "SOS_ON" -> raise("SOS", null, "Nút SOS được bấm", "CRITICAL", "Người dùng bấm SOS 3 lần hoặc té ngã kích hoạt SOS.");
            case "SOS_ON_VITALS" -> raise("SOS", null, "SOS tự động", "CRITICAL", "Chỉ số bất thường kéo dài 5 phút.");
            case "SOS_OFF", "FALL_CLEARED" -> resolveOpen(event.equals("SOS_OFF") ? "SOS" : "FALL");
            default -> { }
        }
    }

    private void raise(String alertType, String vitalType, String title, String severity, String msg) {
        if (alertRepository == null) return;
        dbExecutor.submit(() -> {
            try {
                currentDevice()
                        .map(Device::getPatient)
                        .filter(p -> p != null && p.getPatientId() != null)
                        .ifPresent(patient -> {
                            List<Alert> openAlerts = alertRepository
                                    .findByPatientIdAndAlertTypeAndState(patient.getPatientId(), alertType, "OPEN");
                            if (!openAlerts.isEmpty()) return;

                            Alert entity = new Alert();
                            entity.setPatient(patient);
                            entity.setAlertType(alertType);
                            entity.setVitalType(vitalType);
                            entity.setTitle(title);
                            entity.setSeverity(severity);
                            entity.setMessage(msg);
                            entity.setState("OPEN");
                            entity.setOccurrenceCount(1);
                            entity.setTriggeredAt(LocalDateTime.now(ZoneId.systemDefault()));
                            alertRepository.save(entity);
                        });
            } catch (Exception ignored) {
            }
        });
    }

    private void resolveOpen(String alertType) {
        if (alertRepository == null) return;
        dbExecutor.submit(() -> {
            try {
                currentDevice()
                        .map(Device::getPatient)
                        .filter(p -> p != null && p.getPatientId() != null)
                        .ifPresent(patient -> {
                            List<Alert> openAlerts = alertRepository
                                    .findByPatientIdAndAlertTypeAndState(patient.getPatientId(), alertType, "OPEN");
                            for (Alert a : openAlerts) {
                                a.setState("RESOLVED");
                                alertRepository.save(a);
                            }
                        });
            } catch (Exception ignored) {
            }
        });
    }

    public boolean resolve(long id, String note) {
        if (alertRepository == null) return false;
        return alertRepository.findById(id)
                .filter(a -> !"RESOLVED".equals(a.getState()))
                .map(a -> {
                    a.setState("RESOLVED");
                    a.setResolutionNote(note);
                    alertRepository.save(a);
                    return true;
                })
                .orElse(false);
    }

    public boolean acknowledge(long id) {
        if (alertRepository == null) return false;
        return alertRepository.findById(id)
                .filter(a -> "OPEN".equals(a.getState()))
                .map(a -> {
                    a.setState("ACKNOWLEDGED");
                    alertRepository.save(a);
                    return true;
                })
                .orElse(false);
    }
}
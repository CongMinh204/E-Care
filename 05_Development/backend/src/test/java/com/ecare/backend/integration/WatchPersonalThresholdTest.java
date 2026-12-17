package com.ecare.backend.integration;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.contains;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.live.LiveVitals;
import com.ecare.backend.entity.AlertCodes;
import com.ecare.backend.entity.AlertThreshold;
import com.ecare.backend.entity.Device;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.AlertThresholdRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import com.ecare.backend.service.LiveStore;
import com.ecare.backend.service.WatchAlertWriter;
import java.math.BigDecimal;
import java.util.List;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;
import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

/** The watch judges readings with the patient's personal thresholds when the doctor set them (UC-17, BR-10). */
class WatchPersonalThresholdTest {
    private final AlertThresholdRepository thresholds = mock(AlertThresholdRepository.class);
    private final WatchAlertWriter writer = mock(WatchAlertWriter.class);
    private LiveStore store;
    private long clock = 1_000_000;

    @BeforeEach
    void setUp() {
        var devices = mock(DeviceRepository.class);
        var device = new Device();
        device.setId(5);
        device.setStatus("Active");
        device.setPatient(Patient.builder().patientId(1).build());
        when(devices.findByDeviceUid("TEST-WATCH")).thenReturn(Optional.of(device));
        store = new LiveStore(mock(VitalReadingRepository.class), devices, mock(AlertRepository.class), writer,
                thresholds, "TEST-WATCH");
    }

    @AfterEach
    void tearDown() {
        ReflectionTestUtils.invokeMethod(store, "shutdownExecutor");
    }

    @Test
    void withoutPersonalThresholds110BpmIsHigh() throws Exception {
        when(thresholds.findByPatientPatientId(1)).thenReturn(List.of());
        load();
        send(110, 98, 8);
        verify(writer).raise(eq(1), eq(AlertCodes.TYPE_VITAL_SIGN), eq(AlertCodes.VITAL_HEART_RATE),
                eq(AlertCodes.SEVERITY_WARNING), eq("Nhịp tim cao bất thường"), contains("60-100 bpm"));
    }

    @Test
    void afterTheDoctorRaisesTheLimitTo120_110BpmIsNormal() throws Exception {
        when(thresholds.findByPatientPatientId(1)).thenReturn(List.of(row("Heart Rate", 60, 120), row("SpO2", 88, 100)));
        load();
        send(110, 89, 10);
        verify(writer, never()).raise(any(), anyString(), any(), anyString(), anyString(), anyString());

        send(125, 98, 8);
        verify(writer).raise(eq(1), eq(AlertCodes.TYPE_VITAL_SIGN), eq(AlertCodes.VITAL_HEART_RATE),
                eq(AlertCodes.SEVERITY_WARNING), eq("Nhịp tim cao bất thường"), contains("60-120 bpm"));
    }

    private void load() throws Exception {
        store.reloadThresholds();
        drain();
    }

    private void send(int bpm, int spo2, int samples) throws Exception {
        for (int i = 0; i < samples; i++) {
            clock += 1_000;
            store.onData(new LiveVitals(1, 1, bpm, spo2, true, false, false, false, false, 0, clock));
        }
        drain();
    }

    private void drain() throws Exception {
        var executor = (ExecutorService) ReflectionTestUtils.getField(store, "dbExecutor");
        executor.submit(() -> { }).get(5, TimeUnit.SECONDS);
    }

    private static AlertThreshold row(String type, int min, int max) {
        AlertThreshold row = new AlertThreshold();
        row.setVitalType(type);
        row.setNormalMin(BigDecimal.valueOf(min));
        row.setNormalMax(BigDecimal.valueOf(max));
        return row;
    }
}

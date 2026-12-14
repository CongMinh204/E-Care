package com.ecare.backend.integration;

import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.Device;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import com.ecare.backend.service.LiveStore;
import com.ecare.backend.service.WatchIngestionService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.List;
import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.*;

/** Develop serializes database tasks on one writer per configured watch store. */
class WatchAlertConcurrencyTest {
    @Test
    void queuedRepeatedSignalsReuseAnExistingOpenAlert() throws Exception {
        var devices = mock(DeviceRepository.class);
        var alerts = mock(AlertRepository.class);
        var patient = Patient.builder().patientId(1).build();
        var device = new Device();
        device.setPatient(patient);
        when(devices.findByDeviceUid("TEST-WATCH")).thenReturn(Optional.of(device));
        when(alerts.findByPatientIdAndAlertTypeAndState(1, "SOS", "OPEN"))
                .thenReturn(List.of(), List.of(new Alert()));
        LiveStore store = new LiveStore(mock(VitalReadingRepository.class), devices, alerts, "TEST-WATCH");
        try {
            var ingestion = new WatchIngestionService(store);
            ingestion.onEvent("SOS_ON");
            ingestion.onEvent("SOS_ON");
            var writer = (ExecutorService) ReflectionTestUtils.getField(store, "dbExecutor");
            writer.submit(() -> {}).get(5, TimeUnit.SECONDS);
            verify(alerts, times(1)).save(any(Alert.class));
        } finally {
            ReflectionTestUtils.invokeMethod(store, "shutdownExecutor");
        }
    }
}

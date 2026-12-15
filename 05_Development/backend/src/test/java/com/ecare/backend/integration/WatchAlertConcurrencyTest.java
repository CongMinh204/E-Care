package com.ecare.backend.integration;

import com.ecare.backend.entity.AlertCodes;
import com.ecare.backend.entity.Device;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import com.ecare.backend.service.LiveStore;
import com.ecare.backend.service.WatchAlertWriter;
import com.ecare.backend.service.WatchIngestionService;
import org.junit.jupiter.api.Test;
import org.springframework.test.util.ReflectionTestUtils;

import java.util.Optional;
import java.util.concurrent.ExecutorService;
import java.util.concurrent.TimeUnit;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.*;

/** Database work of the watch runs on one background writer; a failed write must not stop later ones. */
class WatchAlertConcurrencyTest {
    @Test
    void aFailedAlertWriteIsLoggedAndTheNextOneStillRuns() throws Exception {
        var devices = mock(DeviceRepository.class);
        var writer = mock(WatchAlertWriter.class);
        var device = new Device();
        device.setId(5);
        device.setStatus("Active");
        device.setPatient(Patient.builder().patientId(1).build());
        when(devices.findByDeviceUid("TEST-WATCH")).thenReturn(Optional.of(device));
        when(writer.raise(eq(1), eq(AlertCodes.TYPE_SOS), isNull(), any(), any(), any()))
                .thenThrow(new IllegalStateException("database down"))
                .thenReturn(null);
        LiveStore store = new LiveStore(mock(VitalReadingRepository.class), devices, mock(AlertRepository.class),
                writer, "TEST-WATCH");
        try {
            var ingestion = new WatchIngestionService(store);
            ingestion.onEvent("SOS_ON");
            ingestion.onEvent("SOS_ON");
            var executor = (ExecutorService) ReflectionTestUtils.getField(store, "dbExecutor");
            executor.submit(() -> {}).get(5, TimeUnit.SECONDS);
            verify(writer, times(2)).raise(eq(1), eq(AlertCodes.TYPE_SOS), isNull(), any(), any(), any());
        } finally {
            ReflectionTestUtils.invokeMethod(store, "shutdownExecutor");
        }
    }
}

package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

import com.ecare.backend.exception.ApiException;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.UserRepository;
import org.junit.jupiter.api.Test;

class WatchServiceTest {

    @Test
    void initialsUseFirstAndLastWord() {
        assertThat(WatchService.initials("Nguyễn Thị Lan")).isEqualTo("NL");
        assertThat(WatchService.initials("  lan ")).isEqualTo("L");
        assertThat(WatchService.initials("")).isEmpty();
    }

    @Test
    void dashboardFailsWhenNoDeviceIsConfigured() {
        WatchService service = new WatchService(
                new LiveStore(),
                mock(DeviceRepository.class),
                mock(DoctorRepository.class),
                mock(UserRepository.class),
                mock(PatientAccessService.class),
                mock(AlertRepository.class),
                mock(DoctorPatientAlertService.class),
                mock(AuditLogService.class),
                "");
        CurrentActor doctor = new CurrentActor(1, "Doctor", "127.0.0.1");

        assertThatThrownBy(() -> service.dashboard(doctor))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("not assigned");
    }
}

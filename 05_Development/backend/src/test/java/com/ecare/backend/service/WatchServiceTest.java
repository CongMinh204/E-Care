package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.Mockito.mock;

import com.ecare.backend.dto.threshold.WatchThresholds;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DeviceRepository;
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
                mock(AuditLogService.class),
                mock(AlertRepository.class),
                mock(DoctorPatientAlertService.class),
                "");
        CurrentActor doctor = new CurrentActor(1, "Doctor", "127.0.0.1");

        assertThatThrownBy(() -> service.dashboard(doctor))
                .isInstanceOf(ApiException.class)
                .hasMessageContaining("not assigned");
    }

    @Test
    void liveLevelsUseTheDefaultThresholds() {
        WatchThresholds defaults = WatchThresholds.DEFAULTS;

        assertThat(WatchService.status("spo2", 95, defaults)).isEqualTo("NORMAL");
        assertThat(WatchService.status("spo2", 89, defaults)).isEqualTo("WARNING");
        assertThat(WatchService.status("hr", 110, defaults)).isEqualTo("WARNING");
        assertThat(WatchService.status("hr", 0, defaults)).isEqualTo("NONE");
    }

    @Test
    void liveLevelsFollowThePersonalThresholds() {
        // The doctor set SpO2 from 98% and heart rate 60-120 bpm.
        WatchThresholds personal = new WatchThresholds(60, 120, 98, true);

        assertThat(WatchService.status("spo2", 95, personal)).isEqualTo("WARNING");
        assertThat(WatchService.status("spo2", 98, personal)).isEqualTo("NORMAL");
        assertThat(WatchService.status("hr", 110, personal)).isEqualTo("NORMAL");
        assertThat(WatchService.status("hr", 121, personal)).isEqualTo("WARNING");
        assertThat(WatchService.status("spo2", 0, personal)).isEqualTo("NONE");
    }
}

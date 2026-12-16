package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.threshold.PatientThresholdResponse;
import com.ecare.backend.dto.threshold.SaveThresholdsRequest;
import com.ecare.backend.entity.AlertThreshold;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AlertThresholdRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import java.math.BigDecimal;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDate;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.mockito.ArgumentCaptor;

class DoctorThresholdServiceTest {
    private final PatientAccessService access = mock(PatientAccessService.class);
    private final UserRepository users = mock(UserRepository.class);
    private final DeviceRepository devices = mock(DeviceRepository.class);
    private final AlertThresholdRepository thresholds = mock(AlertThresholdRepository.class);
    private final AuditLogService audit = mock(AuditLogService.class);
    private final LiveStore liveStore = mock(LiveStore.class);
    private final CurrentActor doctor = new CurrentActor(7, "Doctor", "127.0.0.1");
    private DoctorThresholdService service;
    private Patient patient;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-16T03:00:00Z"), ZoneOffset.UTC);
        service = new DoctorThresholdService(access, mock(PatientRepository.class), users, devices, thresholds,
                audit, liveStore, clock);
        patient = Patient.builder().patientId(1).userId(11).patientCode("SAMPLE-P0001")
                .dateOfBirth(LocalDate.of(1961, 5, 1)).build();
        User user = new User();
        user.setFullName("Nguyễn Thị Lan");
        when(access.findPatientOrThrow(1)).thenReturn(patient);
        when(users.findById(11)).thenReturn(Optional.of(user));
        when(devices.findByPatientPatientIdInAndStatus(anyList(), eq("Active"))).thenReturn(List.of());
    }

    @Test
    void savingCreatesHeartRateAndSpo2RowsAndReloadsTheWatch() {
        when(thresholds.findByPatientPatientId(1)).thenReturn(new ArrayList<>());

        PatientThresholdResponse result = service.save(doctor, 1, new SaveThresholdsRequest(55, 120, 88));

        assertThat(result.heartRateHigh()).isEqualTo(120);
        assertThat(result.personal()).isTrue();
        assertThat(result.age()).isEqualTo(65);
        @SuppressWarnings("unchecked")
        ArgumentCaptor<List<AlertThreshold>> saved = ArgumentCaptor.forClass(List.class);
        verify(thresholds).saveAll(saved.capture());
        assertThat(saved.getValue()).extracting(AlertThreshold::getVitalType).containsExactly("Heart Rate", "SpO2");
        assertThat(saved.getValue().get(0).getNormalMax()).isEqualByComparingTo(BigDecimal.valueOf(120));
        assertThat(saved.getValue().get(1).getNormalMin()).isEqualByComparingTo(BigDecimal.valueOf(88));
        verify(access).requireResponsibleDoctor(doctor, patient);
        verify(audit).record(eq(7), eq(DoctorThresholdService.SAVE_ACTION), eq("Patient"), eq(1L),
                eq("heartRateLow: '60' -> '55', heartRateHigh: '100' -> '120', spo2Low: '90' -> '88'"), any());
        verify(liveStore).reloadThresholds();
    }

    @Test
    void lowHeartRateMustBeBelowHigh() {
        assertThatThrownBy(() -> service.save(doctor, 1, new SaveThresholdsRequest(120, 120, 90)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.THRESHOLD_INVALID);
        verify(thresholds, never()).saveAll(any());
    }

    @Test
    void valuesOutsideTheSafeRangeAreRefused() {
        for (SaveThresholdsRequest request : List.of(new SaveThresholdsRequest(20, 100, 90),
                new SaveThresholdsRequest(60, 500, 90), new SaveThresholdsRequest(60, 100, 0),
                new SaveThresholdsRequest(60, 100, 100))) {
            assertThatThrownBy(() -> service.save(doctor, 1, request))
                    .isInstanceOf(ApiException.class)
                    .extracting("errorCode").isEqualTo(ErrorCode.THRESHOLD_INVALID);
        }
        verify(thresholds, never()).saveAll(any());
    }

    @Test
    void resetRemovesThePersonalRows() {
        AlertThreshold row = new AlertThreshold();
        row.setVitalType("Heart Rate");
        row.setNormalMin(BigDecimal.valueOf(55));
        row.setNormalMax(BigDecimal.valueOf(120));
        when(thresholds.findByPatientPatientId(1)).thenReturn(List.of(row));

        PatientThresholdResponse result = service.reset(doctor, 1);

        assertThat(result.personal()).isFalse();
        assertThat(result.heartRateHigh()).isEqualTo(100);
        verify(thresholds).deleteAll(List.of(row));
        verify(liveStore).reloadThresholds();
    }
}

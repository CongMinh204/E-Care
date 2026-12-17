package com.ecare.backend.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyList;
import static org.mockito.ArgumentMatchers.anyLong;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;

import com.ecare.backend.dto.device.AssignDeviceRequest;
import com.ecare.backend.dto.device.CreateDeviceRequest;
import com.ecare.backend.dto.device.DeviceResponse;
import com.ecare.backend.entity.Device;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import java.time.Clock;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.List;
import java.util.Optional;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

class StaffDeviceServiceTest {
    private final DeviceRepository devices = mock(DeviceRepository.class);
    private final PatientRepository patients = mock(PatientRepository.class);
    private final UserRepository users = mock(UserRepository.class);
    private final VitalReadingRepository readings = mock(VitalReadingRepository.class);
    private final AuditLogService audit = mock(AuditLogService.class);
    private final LiveStore liveStore = mock(LiveStore.class);
    private final CurrentActor staff = new CurrentActor(2, "Staff", "127.0.0.1");
    private StaffDeviceService service;
    private Patient lan;
    private Patient binh;

    @BeforeEach
    void setUp() {
        Clock clock = Clock.fixed(Instant.parse("2026-12-17T03:00:00Z"), ZoneOffset.UTC);
        service = new StaffDeviceService(devices, patients, users, readings, audit, liveStore, clock);
        lan = Patient.builder().patientId(1).userId(11).patientCode("SAMPLE-P0001").build();
        binh = Patient.builder().patientId(2).userId(12).patientCode("SAMPLE-P0002").build();
        when(patients.findById(1)).thenReturn(Optional.of(lan));
        when(patients.findById(2)).thenReturn(Optional.of(binh));
        when(users.findAllById(anyList())).thenReturn(List.of(user(11, "Nguyễn Thị Lan"), user(12, "Trần Thị Bình")));
        when(users.getReferenceById(2)).thenReturn(user(2, "Staff"));
        when(devices.findByPatientPatientIdInAndStatus(anyList(), eq("Active"))).thenReturn(List.of());
        when(devices.save(any(Device.class))).thenAnswer(call -> {
            Device d = call.getArgument(0);
            d.setId(9);
            return d;
        });
    }

    @Test
    void newWatchIsSavedUpperCaseAndAssigned() {
        DeviceResponse result = service.create(staff, new CreateDeviceRequest("watch-com6-01", 1));

        assertThat(result.deviceUid()).isEqualTo("WATCH-COM6-01");
        assertThat(result.status()).isEqualTo("Active");
        assertThat(result.patientName()).isEqualTo("Nguyễn Thị Lan");
        assertThat(result.assignedAt()).isEqualTo(LocalDateTime.of(2026, 12, 17, 10, 0));
        verify(audit).recordInTransaction(eq(2), eq(StaffDeviceService.CREATE_ACTION), eq("Device"), eq(9L),
                eq(1), eq("device: WATCH-COM6-01, patient: SAMPLE-P0001"), any());
        verify(liveStore).reloadThresholds();
    }

    @Test
    void aWatchCodeCanOnlyBeUsedOnce() {
        when(devices.existsByDeviceUidIgnoreCase("WATCH-COM6-01")).thenReturn(true);

        assertThatThrownBy(() -> service.create(staff, new CreateDeviceRequest("watch-com6-01", null)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.DEVICE_UID_TAKEN);
        verify(devices, never()).save(any());
    }

    @Test
    void reassigningMovesTheWatchToTheNewPatient() {
        Device watch = device(5, lan);
        when(devices.findByIdForUpdate(5)).thenReturn(Optional.of(watch));

        DeviceResponse result = service.assign(staff, 5, new AssignDeviceRequest(2));

        assertThat(result.patientId()).isEqualTo(2);
        assertThat(watch.getStatus()).isEqualTo("Active");
        verify(audit).recordInTransaction(eq(2), eq(StaffDeviceService.ASSIGN_ACTION), eq("Device"), eq(5L),
                eq(2), eq("device: WATCH-COM6-01, patient: 'SAMPLE-P0001' -> 'SAMPLE-P0002'"), any());
        verify(liveStore).reloadThresholds();
    }

    @Test
    void takingTheWatchBackFreesIt() {
        Device watch = device(5, lan);
        when(devices.findByIdForUpdate(5)).thenReturn(Optional.of(watch));

        DeviceResponse result = service.assign(staff, 5, new AssignDeviceRequest(null));

        assertThat(result.patientId()).isNull();
        assertThat(watch.getStatus()).isEqualTo("Inactive");
        assertThat(watch.getPatient()).isNull();
        verify(audit).recordInTransaction(eq(2), eq(StaffDeviceService.UNASSIGN_ACTION), eq("Device"), eq(5L),
                eq(1), eq("device: WATCH-COM6-01, patient: 'SAMPLE-P0001' -> ''"), any());
    }

    @Test
    void aPatientCannotWearTwoWatches() {
        Device other = device(6, binh);
        other.setDeviceUid("SAMPLE-WATCH-0002");
        when(devices.findByIdForUpdate(5)).thenReturn(Optional.of(device(5, null)));
        when(devices.findByPatientPatientIdInAndStatus(List.of(2), "Active")).thenReturn(List.of(other));

        assertThatThrownBy(() -> service.assign(staff, 5, new AssignDeviceRequest(2)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.PATIENT_HAS_DEVICE);
        assertThatThrownBy(() -> service.create(staff, new CreateDeviceRequest("NEW-WATCH", 2)))
                .isInstanceOf(ApiException.class)
                .extracting("errorCode").isEqualTo(ErrorCode.PATIENT_HAS_DEVICE);
        verify(audit, never()).recordInTransaction(any(), any(), any(), anyLong(), any(), any(), any());
    }

    @Test
    void keepingTheSamePatientChangesNothing() {
        Device watch = device(5, lan);
        when(devices.findByIdForUpdate(5)).thenReturn(Optional.of(watch));
        when(devices.findByPatientPatientIdInAndStatus(List.of(1), "Active")).thenReturn(List.of(watch));

        service.assign(staff, 5, new AssignDeviceRequest(1));

        verify(audit, never()).recordInTransaction(any(), any(), any(), anyLong(), any(), any(), any());
        verify(liveStore, never()).reloadThresholds();
    }

    @Test
    void listShowsTheLatestReadingOfEachWatch() {
        when(devices.findAllWithPatient()).thenReturn(List.of(device(5, lan), device(6, null)));
        LocalDateTime last = LocalDateTime.of(2026, 12, 17, 9, 30);
        when(readings.findLastReadingTimePerDevice()).thenReturn(List.<Object[]>of(new Object[] {5, last}));

        List<DeviceResponse> list = service.list();

        assertThat(list).extracting(DeviceResponse::lastReadingAt).containsExactly(last, null);
        assertThat(list.get(0).patientName()).isEqualTo("Nguyễn Thị Lan");
        assertThat(list.get(1).patientName()).isNull();
        verify(audit, never()).recordInTransaction(any(), any(), any(), anyLong(), isNull(), any(), any());
    }

    private static Device device(int id, Patient patient) {
        Device d = new Device();
        d.setId(id);
        d.setDeviceUid("WATCH-COM6-01");
        d.setPatient(patient);
        d.setStatus(patient == null ? "Inactive" : "Active");
        d.setAssignedAt(LocalDateTime.of(2026, 12, 1, 8, 0));
        return d;
    }

    private static User user(int id, String name) {
        User u = new User();
        u.setUserId(id);
        u.setFullName(name);
        return u;
    }
}

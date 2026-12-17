package com.ecare.backend.service;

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
import java.time.LocalDateTime;
import java.time.temporal.ChronoUnit;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;
import org.springframework.transaction.support.TransactionSynchronization;
import org.springframework.transaction.support.TransactionSynchronizationManager;

/**
 * UC-35 Manage Devices (Staff, ST_ThietBi): register a watch and assign it to the patient who wears it, or take
 * it back. A watch belongs to at most one patient (BR-20); an assigned watch is Active, a free one Inactive.
 * The watch's readings and the doctor's personal thresholds follow the patient it is assigned to.
 */
@Service
@RequiredArgsConstructor
public class StaffDeviceService {

    static final String ACTIVE = "Active";
    static final String INACTIVE = "Inactive";
    static final String CREATE_ACTION = "DEVICE_CREATE";
    static final String ASSIGN_ACTION = "DEVICE_ASSIGN";
    static final String UNASSIGN_ACTION = "DEVICE_UNASSIGN";

    private final DeviceRepository deviceRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final VitalReadingRepository vitalReadingRepository;
    private final AuditLogService auditLogService;
    private final LiveStore liveStore;
    private final Clock clinicClock;

    @Transactional(readOnly = true)
    public List<DeviceResponse> list() {
        List<Device> devices = deviceRepository.findAllWithPatient();
        Map<Integer, LocalDateTime> lastReading = new HashMap<>();
        for (Object[] row : vitalReadingRepository.findLastReadingTimePerDevice()) {
            lastReading.put((Integer) row[0], (LocalDateTime) row[1]);
        }
        Map<Integer, String> names = patientNames(devices.stream()
                .map(Device::getPatient).filter(Objects::nonNull).toList());
        return devices.stream()
                .map(d -> toResponse(d, names, lastReading.get(d.getId())))
                .toList();
    }

    @Transactional
    public DeviceResponse create(CurrentActor actor, CreateDeviceRequest request) {
        String uid = request.deviceUid().trim().toUpperCase();
        if (deviceRepository.existsByDeviceUidIgnoreCase(uid)) {
            throw new ApiException(ErrorCode.DEVICE_UID_TAKEN);
        }
        Patient patient = request.patientId() == null ? null : requirePatient(request.patientId());
        Device device = new Device();
        device.setDeviceUid(uid);
        if (patient != null) {
            checkPatientFree(device, patient);
        }
        place(device, patient, actor);
        deviceRepository.save(device);
        auditLogService.recordInTransaction(actor.userId(), CREATE_ACTION, "Device", device.getId().longValue(),
                patient == null ? null : patient.getPatientId(),
                "device: " + uid + (patient == null ? "" : ", patient: " + patient.getPatientCode()),
                actor.ipAddress());
        afterCommitReloadThresholds();
        return toResponse(device, patientNames(patient == null ? List.of() : List.of(patient)), null);
    }

    @Transactional
    public DeviceResponse assign(CurrentActor actor, Integer deviceId, AssignDeviceRequest request) {
        Device device = deviceRepository.findByIdForUpdate(deviceId)
                .orElseThrow(() -> new ApiException(ErrorCode.DEVICE_NOT_FOUND));
        Patient before = device.getPatient();
        Patient patient = request.patientId() == null ? null : requirePatient(request.patientId());
        if (sameId(before, patient)) {
            return toResponse(device, patientNames(before == null ? List.of() : List.of(before)), null);
        }
        if (patient != null) {
            checkPatientFree(device, patient);
        }
        place(device, patient, actor);

        String details = "device: " + device.getDeviceUid() + ", patient: '"
                + (before == null ? "" : before.getPatientCode()) + "' -> '"
                + (patient == null ? "" : patient.getPatientCode()) + "'";
        // The entry belongs to the new wearer; taking the watch back belongs to the previous one.
        Patient touched = patient != null ? patient : before;
        auditLogService.recordInTransaction(actor.userId(), patient == null ? UNASSIGN_ACTION : ASSIGN_ACTION,
                "Device", device.getId().longValue(), touched == null ? null : touched.getPatientId(),
                details, actor.ipAddress());
        afterCommitReloadThresholds();
        return toResponse(device, patientNames(patient == null ? List.of() : List.of(patient)), null);
    }

    /**
     * Refuses to put a second watch on a patient who already wears one, so the readings of one patient never come
     * from two watches. {@code device} is the watch being assigned (it may not be saved yet).
     */
    private void checkPatientFree(Device device, Patient patient) {
        boolean wearsAnother = deviceRepository
                .findByPatientPatientIdInAndStatus(List.of(patient.getPatientId()), ACTIVE).stream()
                .anyMatch(worn -> device.getId() == null || !device.getId().equals(worn.getId()));
        if (wearsAnother) {
            throw new ApiException(ErrorCode.PATIENT_HAS_DEVICE);
        }
    }

    /** Puts the watch on the patient (Active) or takes it back (Inactive, no patient). */
    private void place(Device device, Patient patient, CurrentActor actor) {
        device.setPatient(patient);
        device.setStatus(patient == null ? INACTIVE : ACTIVE);
        device.setAssignedAt(LocalDateTime.now(clinicClock.withZone(AppointmentService.CLINIC_ZONE))
                .truncatedTo(ChronoUnit.SECONDS));
        device.setAssignedBy(userRepository.getReferenceById(actor.userId()));
    }

    /** The board's patient may have changed: its thresholds are read again once the change is saved. */
    private void afterCommitReloadThresholds() {
        if (!TransactionSynchronizationManager.isSynchronizationActive()) {
            liveStore.reloadThresholds();
            return;
        }
        TransactionSynchronizationManager.registerSynchronization(new TransactionSynchronization() {
            @Override
            public void afterCommit() {
                liveStore.reloadThresholds();
            }
        });
    }

    private Patient requirePatient(Integer patientId) {
        return patientRepository.findById(patientId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient not found"));
    }

    private static boolean sameId(Patient a, Patient b) {
        Integer idA = a == null ? null : a.getPatientId();
        Integer idB = b == null ? null : b.getPatientId();
        return Objects.equals(idA, idB);
    }

    private Map<Integer, String> patientNames(List<Patient> patients) {
        if (patients.isEmpty()) {
            return Map.of();
        }
        Map<Integer, String> nameOfUser = userRepository.findAllById(
                        patients.stream().map(Patient::getUserId).distinct().toList()).stream()
                .collect(Collectors.toMap(User::getUserId, u -> u.getFullName() == null ? "" : u.getFullName()));
        return patients.stream().collect(Collectors.toMap(Patient::getPatientId,
                p -> nameOfUser.getOrDefault(p.getUserId(), ""), (a, b) -> a));
    }

    private static DeviceResponse toResponse(Device d, Map<Integer, String> names, LocalDateTime lastReadingAt) {
        Patient p = d.getPatient();
        return new DeviceResponse(d.getId(), d.getDeviceUid(), d.getStatus(),
                p == null ? null : p.getPatientId(),
                p == null ? null : p.getPatientCode(),
                p == null ? null : names.get(p.getPatientId()),
                d.getAssignedAt(), lastReadingAt);
    }
}

package com.ecare.backend.service;

import com.ecare.backend.dto.patient.PatientSummaryResponse;
import com.ecare.backend.dto.threshold.PatientThresholdResponse;
import com.ecare.backend.dto.threshold.SaveThresholdsRequest;
import com.ecare.backend.dto.threshold.WatchThresholds;
import com.ecare.backend.entity.AlertThreshold;
import com.ecare.backend.entity.Device;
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
import java.time.LocalDate;
import java.time.Period;
import java.util.HashMap;
import java.util.List;
import java.util.Map;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * Personal alert thresholds of the watch (UC-17 Set Personal Alert Thresholds, DR_CauHinhNguong). Only the
 * responsible doctor sets them; a personal value overrides the default (BR-10). The watch board picks up the
 * change at once (LiveStore).
 */
@Service
@RequiredArgsConstructor
public class DoctorThresholdService {
    static final String SAVE_ACTION = "UPDATE_ALERT_THRESHOLD";
    static final String RESET_ACTION = "RESET_ALERT_THRESHOLD";
    private static final String ACTIVE = "Active";

    private final PatientAccessService patientAccessService;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final DeviceRepository deviceRepository;
    private final AlertThresholdRepository thresholdRepository;
    private final AuditLogService auditLogService;
    private final LiveStore liveStore;
    private final Clock clinicClock;

    /** The doctor's patients with their watch and the thresholds in use. */
    @Transactional(readOnly = true)
    public List<PatientThresholdResponse> list(CurrentActor actor) {
        Integer doctorId = patientAccessService.requireDoctorId(actor);
        List<PatientSummaryResponse> patients = patientRepository.findSummariesForDoctor(doctorId);
        if (patients.isEmpty()) {
            return List.of();
        }
        List<Integer> ids = patients.stream().map(PatientSummaryResponse::patientId).toList();
        Map<Integer, String> devices = new HashMap<>();
        for (Device device : deviceRepository.findByPatientPatientIdInAndStatus(ids, ACTIVE)) {
            devices.putIfAbsent(device.getPatient().getPatientId(), device.getDeviceUid());
        }
        Map<Integer, List<AlertThreshold>> rows = thresholdRepository.findByPatientPatientIdIn(ids).stream()
                .collect(Collectors.groupingBy(row -> row.getPatient().getPatientId()));
        return patients.stream()
                .map(p -> response(p.patientId(), p.patientCode(), p.fullName(), p.dateOfBirth(),
                        devices.get(p.patientId()), WatchThresholds.from(rows.getOrDefault(p.patientId(), List.of()))))
                .toList();
    }

    @Transactional(readOnly = true)
    public PatientThresholdResponse get(CurrentActor actor, Integer patientId) {
        Patient patient = requireResponsible(actor, patientId);
        return response(patient, WatchThresholds.from(thresholdRepository.findByPatientPatientId(patientId)));
    }

    @Transactional
    public PatientThresholdResponse save(CurrentActor actor, Integer patientId, SaveThresholdsRequest request) {
        Patient patient = requireResponsible(actor, patientId);
        validate(request);
        List<AlertThreshold> rows = thresholdRepository.findByPatientPatientId(patientId);
        WatchThresholds before = WatchThresholds.from(rows);

        User doctor = userRepository.getReferenceById(actor.userId());
        AlertThreshold heartRate = row(rows, patient, WatchThresholds.HEART_RATE, "bpm");
        heartRate.setNormalMin(BigDecimal.valueOf(request.heartRateLow()));
        heartRate.setNormalMax(BigDecimal.valueOf(request.heartRateHigh()));
        // The watch has one level of abnormal values: the danger columns hold the same limits.
        heartRate.setDangerLow(heartRate.getNormalMin());
        heartRate.setDangerHigh(heartRate.getNormalMax());
        heartRate.setUpdatedBy(doctor);

        AlertThreshold spo2 = row(rows, patient, WatchThresholds.SPO2, "%");
        spo2.setNormalMin(BigDecimal.valueOf(request.spo2Low()));
        spo2.setNormalMax(BigDecimal.valueOf(100));
        spo2.setDangerLow(spo2.getNormalMin());
        spo2.setDangerHigh(spo2.getNormalMax());
        spo2.setUpdatedBy(doctor);
        thresholdRepository.saveAll(List.of(heartRate, spo2));

        WatchThresholds after = new WatchThresholds(request.heartRateLow(), request.heartRateHigh(),
                request.spo2Low(), true);
        auditLogService.record(actor.userId(), SAVE_ACTION, "Patient", patientId.longValue(),
                changes(before, after), actor.ipAddress());
        liveStore.reloadThresholds();
        return response(patient, after);
    }

    /** Removes the personal thresholds: the defaults apply again. */
    @Transactional
    public PatientThresholdResponse reset(CurrentActor actor, Integer patientId) {
        Patient patient = requireResponsible(actor, patientId);
        List<AlertThreshold> rows = thresholdRepository.findByPatientPatientId(patientId);
        if (!rows.isEmpty()) {
            WatchThresholds before = WatchThresholds.from(rows);
            thresholdRepository.deleteAll(rows);
            auditLogService.record(actor.userId(), RESET_ACTION, "Patient", patientId.longValue(),
                    changes(before, WatchThresholds.DEFAULTS), actor.ipAddress());
            liveStore.reloadThresholds();
        }
        return response(patient, WatchThresholds.DEFAULTS);
    }

    /** Values a doctor may set, checked again here because the request can come from any client. */
    static void validate(SaveThresholdsRequest request) {
        int low = request.heartRateLow();
        int high = request.heartRateHigh();
        int spo2 = request.spo2Low();
        // Same limits as the web form: heart rate low 30-100, heart rate high 60-220, SpO2 low 70-99.
        boolean valid = low >= 30 && low <= 100
                && high >= 60 && high <= 220
                && spo2 >= 70 && spo2 <= 99
                && low < high;
        if (!valid) {
            throw new ApiException(ErrorCode.THRESHOLD_INVALID);
        }
    }

    private Patient requireResponsible(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireResponsibleDoctor(actor, patient);
        return patient;
    }

    private static AlertThreshold row(List<AlertThreshold> rows, Patient patient, String vitalType, String unit) {
        return rows.stream().filter(r -> vitalType.equals(r.getVitalType())).findFirst().orElseGet(() -> {
            AlertThreshold created = new AlertThreshold();
            created.setPatient(patient);
            created.setVitalType(vitalType);
            created.setUnit(unit);
            return created;
        });
    }

    static String changes(WatchThresholds before, WatchThresholds after) {
        return "heartRateLow: '" + before.heartRateLow() + "' -> '" + after.heartRateLow() + "'"
                + ", heartRateHigh: '" + before.heartRateHigh() + "' -> '" + after.heartRateHigh() + "'"
                + ", spo2Low: '" + before.spo2Low() + "' -> '" + after.spo2Low() + "'";
    }

    private PatientThresholdResponse response(Patient patient, WatchThresholds limits) {
        String name = userRepository.findById(patient.getUserId()).map(User::getFullName).orElse(null);
        String device = deviceRepository.findByPatientPatientIdInAndStatus(List.of(patient.getPatientId()), ACTIVE)
                .stream().map(Device::getDeviceUid).findFirst().orElse(null);
        return response(patient.getPatientId(), patient.getPatientCode(), name, patient.getDateOfBirth(), device, limits);
    }

    private PatientThresholdResponse response(Integer patientId, String code, String name, LocalDate birth,
                                              String device, WatchThresholds limits) {
        Integer age = birth == null ? null : Period.between(birth, LocalDate.now(clinicClock.withZone(
                AppointmentService.CLINIC_ZONE))).getYears();
        return new PatientThresholdResponse(patientId, code, name, age, device,
                limits.heartRateLow(), limits.heartRateHigh(), limits.spo2Low(), limits.personal());
    }
}

package com.ecare.backend.service;

import com.ecare.backend.dto.live.LiveVitals;
import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.DeviceRepository;
import com.ecare.backend.repository.PatientRepository;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;
import java.util.Objects;

/** Serial input is attributed at receipt; alerts have database IDs, never RAM IDs. */
@Service
public class WatchIngestionService {
    private final LiveStore store;
    private final DeviceRepository deviceRepository;
    private final PatientRepository patientRepository;
    private final AlertRepository alertRepository;
    private final Clock clinicClock;
    private final String deviceUid;
    private LiveStore.Assignment currentAssignment;
    private int hrHighCount;
    private int spo2LowCount;

    public WatchIngestionService(LiveStore store, DeviceRepository deviceRepository,
                                 PatientRepository patientRepository, AlertRepository alertRepository,
                                 Clock clinicClock,
                                 @Value("${ecare.serial.device-uid:${ECARE_SERIAL_DEVICE_UID:}}") String deviceUid) {
        this.store = store;
        this.deviceRepository = deviceRepository;
        this.patientRepository = patientRepository;
        this.alertRepository = alertRepository;
        this.clinicClock = clinicClock;
        this.deviceUid = deviceUid;
    }

    @Transactional
    public synchronized void onData(LiveVitals vitals) {
        Patient patient = assignedPatient();
        if (patient == null) return;
        store.onData(currentAssignment, vitals);
        if (!vitals.finger() || vitals.bpm() <= 0 || vitals.spo2() <= 0) {
            hrHighCount = 0;
            spo2LowCount = 0;
            return;
        }
        // Preserve the existing serial thresholds: ten consecutive samples (~3 seconds).
        hrHighCount = vitals.bpm() > 120 ? Math.min(hrHighCount + 1, 10) : 0;
        spo2LowCount = vitals.spo2() < 94 ? Math.min(spo2LowCount + 1, 10) : 0;
        if (hrHighCount >= 10) {
            raise(patient, "Vital Sign", "Heart Rate", "Critical", "Nhịp tim cao bất thường",
                    "Nhịp tim " + vitals.bpm() + " bpm, vượt ngưỡng nguy hiểm 120 bpm.");
        }
        if (spo2LowCount >= 10) {
            raise(patient, "Vital Sign", "SpO2", "Warning", "SpO₂ thấp " + vitals.spo2() + "%",
                    "SpO₂ " + vitals.spo2() + "% thấp hơn ngưỡng an toàn 94%.");
        }
    }

    @Transactional
    public synchronized void onEvent(String event) {
        Patient patient = assignedPatient();
        if (patient == null) return;
        if (!"FALL_DETECTED".equals(event) && !"SOS_ON".equals(event) && !"SOS_ON_VITALS".equals(event)) {
            return; // Device clearing/normalization does not resolve a clinical alert.
        }
        switch (event) {
            case "FALL_DETECTED" -> raise(patient, "Fall", null, "Critical",
                    "Té ngã", "Cảm biến phát hiện té ngã.");
            case "SOS_ON" -> raise(patient, "SOS", null, "Critical",
                    "Nút SOS được bấm", "Người dùng bấm SOS 3 lần.");
            case "SOS_ON_VITALS" -> raise(patient, "SOS", null, "Critical",
                    "SOS tự động", "Chỉ số bất thường kéo dài 15 phút.");
            default -> { }
        }
    }

    private Patient assignedPatient() {
        var device = deviceUid == null || deviceUid.isBlank() ? null
                : deviceRepository.findForWatchIngestion(deviceUid).orElse(null);
        Patient patient = device != null && "Active".equals(device.getStatus()) ? device.getPatient() : null;
        LiveStore.Assignment assignment = patient == null ? null
                : new LiveStore.Assignment(device.getId(), patient.getPatientId(), device.getAssignedAt());
        if (assignment == null || !Objects.equals(currentAssignment, assignment)) {
            hrHighCount = 0;
            spo2LowCount = 0;
            store.clear();
            currentAssignment = assignment;
        }
        return patient;
    }

    private void raise(Patient patient, String type, String vitalType, String severity, String title, String message) {
        // The patient lock also prevents duplicate inserts from two assigned devices/backends.
        patientRepository.findForAlertIngestion(patient.getPatientId()).orElseThrow();
        var existing = alertRepository.findMatchingUnresolvedForUpdate(patient.getPatientId(), type, vitalType);
        Alert alert;
        if (existing.isEmpty()) {
            alert = new Alert();
            alert.setPatient(patient);
            alert.setAlertType(type);
            alert.setVitalType(vitalType);
            alert.setSeverity(severity);
            alert.setState("Open");
            alert.setOccurrenceCount(1);
        } else {
            alert = existing.getFirst();
            alert.setOccurrenceCount(alert.getOccurrenceCount() + 1);
            if ("Critical".equals(severity)) alert.setSeverity("Critical");
        }
        alert.setTitle(title);
        alert.setMessage(message);
        alert.setTriggeredAt(LocalDateTime.now(clinicClock.withZone(AppointmentService.CLINIC_ZONE)));
        alertRepository.save(alert);
    }
}

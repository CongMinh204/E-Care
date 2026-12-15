package com.ecare.backend.service;

import com.ecare.backend.entity.Alert;
import com.ecare.backend.entity.AlertCodes;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.repository.AlertRepository;
import com.ecare.backend.repository.PatientRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.Clock;
import java.time.LocalDateTime;

/** Writes the alerts raised by the watch board in their own transaction. */
@Service
@RequiredArgsConstructor
public class WatchAlertWriter {
    static final String CLOSED_ON_WATCH_NOTE = "Bệnh nhân tắt trên đồng hồ";

    private final PatientRepository patientRepository;
    private final AlertRepository alertRepository;
    private final Clock clinicClock;

    /**
     * BR-13: an open or acknowledged alert of the same kind for the same patient is
     * updated (occurrence count, latest message), not duplicated.
     */
    @Transactional
    public Alert raise(Integer patientId, String alertType, String vitalType, String severity,
                       String title, String message) {
        // The patient row lock stops two threads or back ends from inserting the same alert twice.
        Patient patient = patientRepository.findByIdForUpdate(patientId).orElseThrow();
        var existing = alertRepository.findMatchingUnresolvedForUpdate(patientId, alertType, vitalType);
        Alert alert;
        if (existing.isEmpty()) {
            alert = new Alert();
            alert.setPatient(patient);
            alert.setAlertType(alertType);
            alert.setVitalType(vitalType);
            alert.setSeverity(severity);
            alert.setState(AlertCodes.STATE_OPEN);
            alert.setOccurrenceCount(1);
        } else {
            alert = existing.getFirst();
            alert.setOccurrenceCount(alert.getOccurrenceCount() + 1);
            if (AlertCodes.SEVERITY_CRITICAL.equals(severity)) {
                alert.setSeverity(AlertCodes.SEVERITY_CRITICAL);
            }
        }
        alert.setTitle(title);
        alert.setMessage(message);
        alert.setTriggeredAt(LocalDateTime.now(clinicClock.withZone(AppointmentService.CLINIC_ZONE)));
        return alertRepository.save(alert);
    }

    /** The patient turned SOS or the fall warning off on the watch (FALL or SOS only). */
    @Transactional
    public int resolveFromWatch(Integer patientId, String alertType) {
        if (!AlertCodes.TYPE_SOS.equals(alertType) && !AlertCodes.TYPE_FALL.equals(alertType)) {
            throw new IllegalArgumentException("Only SOS and fall alerts are closed from the watch");
        }
        return alertRepository.resolveFromWatch(patientId, alertType, CLOSED_ON_WATCH_NOTE);
    }
}

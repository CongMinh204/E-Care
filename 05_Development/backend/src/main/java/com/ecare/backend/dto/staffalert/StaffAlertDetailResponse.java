package com.ecare.backend.dto.staffalert;

import java.time.LocalDateTime;
import java.util.List;

/** Staff alert detail of one patient: the alerts and who to call (patient, responsible doctor, family). */
public record StaffAlertDetailResponse(
        Integer patientId,
        String patientCode,
        String patientName,
        String patientPhone,
        String emergencyContact,
        Contact responsibleDoctor,
        List<FamilyContact> familyMembers,
        List<AlertItem> alerts
) {

    public record Contact(String name, String phone) {
    }

    public record FamilyContact(String name, String phone, String relationship, boolean primaryContact) {
    }

    public record AlertItem(
            Long alertId,
            String alertType,
            String title,
            String message,
            String severity,
            String state,
            LocalDateTime triggeredAt,
            Integer occurrenceCount,
            String resolutionNote
    ) {
    }
}

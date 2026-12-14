package com.ecare.backend.dto.familylink;

import java.time.LocalDateTime;

public record FamilyLinkItemResponse(
        Integer id,
        Integer patientId,
        Integer familyMemberId,
        Integer counterpartUserId,
        String counterpartName,
        String counterpartPhone,
        String relationship,
        boolean primaryContact,
        String status,
        Integer requestedBy,
        LocalDateTime requestedAt,
        LocalDateTime respondedAt) {
}

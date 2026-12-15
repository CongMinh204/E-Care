package com.ecare.backend.dto.audit;

import java.util.List;

public record AuditLogPageResponse(
        List<AuditLogRow> items,
        int page,
        int size,
        long totalElements,
        int totalPages) {
}

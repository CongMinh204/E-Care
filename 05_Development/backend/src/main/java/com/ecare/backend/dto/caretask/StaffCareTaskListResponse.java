package com.ecare.backend.dto.caretask;

import java.util.List;

public record StaffCareTaskListResponse(
        long assignedCount,
        long inProgressCount,
        long completedTodayCount,
        List<CareTaskResponse> items) {
}

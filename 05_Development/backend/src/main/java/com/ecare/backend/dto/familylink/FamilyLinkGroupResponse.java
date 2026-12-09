package com.ecare.backend.dto.familylink;

import java.util.List;

public record FamilyLinkGroupResponse(
        List<FamilyLinkItemResponse> incomingPending,
        List<FamilyLinkItemResponse> outgoingPending,
        List<FamilyLinkItemResponse> accepted) {
}

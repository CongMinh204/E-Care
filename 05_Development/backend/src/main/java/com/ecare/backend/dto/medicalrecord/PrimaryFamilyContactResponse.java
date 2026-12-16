package com.ecare.backend.dto.medicalrecord;

import com.fasterxml.jackson.annotation.JsonInclude;

@JsonInclude(JsonInclude.Include.NON_NULL)
public record PrimaryFamilyContactResponse(String fullName, String address, String phone) {
}

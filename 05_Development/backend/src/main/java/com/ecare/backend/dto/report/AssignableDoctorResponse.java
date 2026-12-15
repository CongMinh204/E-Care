package com.ecare.backend.dto.report;

/** An active doctor who can take over patients (ST_DoiBacSi). */
public record AssignableDoctorResponse(
        Integer doctorId,
        String doctorName,
        String specialty,
        String room,
        long managedPatients) {
}

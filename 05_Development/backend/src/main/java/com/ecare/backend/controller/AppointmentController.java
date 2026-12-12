package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.appointment.AppointmentResponse;
import com.ecare.backend.dto.appointment.BookablePatientResponse;
import com.ecare.backend.dto.appointment.BookingDoctorResponse;
import com.ecare.backend.dto.appointment.CreateAppointmentRequest;
import com.ecare.backend.dto.appointment.DaySlotsResponse;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.AppointmentCancelService;
import com.ecare.backend.service.AppointmentService;
import com.ecare.backend.service.VisitResultPdfService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import java.time.LocalDate;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.format.annotation.DateTimeFormat;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.HttpStatus;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** UC-10 Book Medical Appointment and the appointment list, for the elderly user and family members (mobile). */
@RestController
@RequestMapping("/api/v1/appointments")
@RequiredArgsConstructor
public class AppointmentController {

    private final AppointmentService appointmentService;
    private final AppointmentCancelService appointmentCancelService;
    private final VisitResultPdfService visitResultPdfService;

    /** GET /api/v1/appointments/bookable-patients: who the logged-in user may book for. */
    @GetMapping("/bookable-patients")
    public ResponseEntity<ApiResponse<List<BookablePatientResponse>>> bookablePatients(
            @AuthenticationPrincipal AuthenticatedUser user) {
        var patients = appointmentService.listBookablePatients(user);

        return ResponseEntity.ok(
                ApiResponse.<List<BookablePatientResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(patients)
                        .build()
        );
    }

    /** GET /api/v1/appointments/specialties: specialties that can be booked. */
    @GetMapping("/specialties")
    public ResponseEntity<ApiResponse<List<String>>> specialties() {
        return ResponseEntity.ok(
                ApiResponse.<List<String>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(appointmentService.listSpecialties())
                        .build()
        );
    }

    /**
     * GET /api/v1/appointments/doctors?specialty=Tim%20m%E1%BA%A1ch: doctors that can be booked, with their
     * earliest free slot; with a specialty only its doctors, earliest free first. With patientId the earliest
     * slot skips the days that patient already has an appointment.
     */
    @GetMapping("/doctors")
    public ResponseEntity<ApiResponse<List<BookingDoctorResponse>>> doctors(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(required = false) String specialty,
            @RequestParam(required = false) Integer patientId) {
        var doctors = appointmentService.listDoctors(user, specialty, patientId);

        return ResponseEntity.ok(
                ApiResponse.<List<BookingDoctorResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(doctors)
                        .build()
        );
    }

    /** GET /api/v1/appointments/doctors/{doctorId}/slots?from=2026-12-10&days=7 */
    @GetMapping("/doctors/{doctorId}/slots")
    public ResponseEntity<ApiResponse<List<DaySlotsResponse>>> slots(
            @PathVariable Integer doctorId,
            @RequestParam(required = false) @DateTimeFormat(iso = DateTimeFormat.ISO.DATE) LocalDate from,
            @RequestParam(required = false) Integer days) {
        var slots = appointmentService.listSlots(doctorId, from, days);

        return ResponseEntity.ok(
                ApiResponse.<List<DaySlotsResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(slots)
                        .build()
        );
    }

    /** POST /api/v1/appointments: books a free slot; confirmed at once. */
    @PostMapping
    public ResponseEntity<ApiResponse<AppointmentResponse>> book(
            @AuthenticationPrincipal AuthenticatedUser user,
            @Valid @RequestBody CreateAppointmentRequest request) {
        var appointment = appointmentService.book(user, request);

        return ResponseEntity.status(HttpStatus.CREATED).body(
                ApiResponse.<AppointmentResponse>builder()
                        .success(true)
                        .message("Appointment booked")
                        .payload(appointment)
                        .build()
        );
    }

    /** POST /api/v1/appointments/{appointmentId}/cancel: the elderly user or a linked family member cancels. */
    @PostMapping("/{appointmentId}/cancel")
    public ResponseEntity<ApiResponse<AppointmentResponse>> cancel(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        var appointment = appointmentCancelService.cancelByPatient(user, appointmentId, ClientIp.of(http));

        return ResponseEntity.ok(
                ApiResponse.<AppointmentResponse>builder()
                        .success(true)
                        .message("Appointment cancelled")
                        .payload(appointment)
                        .build()
        );
    }

    /** GET /api/v1/appointments?patientId=7: the patient's appointments, newest first. */
    @GetMapping
    public ResponseEntity<ApiResponse<List<AppointmentResponse>>> list(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam Integer patientId) {
        var appointments = appointmentService.listAppointments(user, patientId);

        return ResponseEntity.ok(
                ApiResponse.<List<AppointmentResponse>>builder()
                        .success(true)
                        .message("Request successful")
                        .payload(appointments)
                        .build()
        );
    }

    /**
     * GET /api/v1/appointments/7/result.pdf: the "Kết quả khám bệnh" PDF of a completed visit (UC-27), for the
     * elderly user, an accepted family member or a doctor who treats the patient. Shown inline; the apps save it.
     */
    @GetMapping(value = "/{appointmentId}/result.pdf", produces = MediaType.APPLICATION_PDF_VALUE)
    public ResponseEntity<byte[]> resultPdf(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest httpRequest) {
        byte[] pdf = visitResultPdfService.export(user, appointmentId, ClientIp.of(httpRequest));
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline()
                        .filename("ket-qua-kham-" + appointmentId + ".pdf").build().toString())
                .body(pdf);
    }
}

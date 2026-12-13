package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.appointment.DoctorAppointmentDetailResponse;
import com.ecare.backend.dto.appointment.PrescribingContextResponse;
import com.ecare.backend.dto.appointment.DoctorAppointmentListResponse;
import com.ecare.backend.dto.appointment.SaveCareNoteRequest;
import com.ecare.backend.dto.appointment.SaveExamRequest;
import com.ecare.backend.security.AuthenticatedUser;
import com.ecare.backend.security.ClientIp;
import com.ecare.backend.service.DoctorAppointmentService;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/** The doctor's medical appointments (DR_LichKham), result (UC-26, DR_KetQuaKham) and care note (DR_GhiChu). */
@RestController
@RequestMapping("/api/v1/doctor/appointments")
@RequiredArgsConstructor
public class DoctorAppointmentController {

    private final DoctorAppointmentService doctorAppointmentService;

    /** GET /api/v1/doctor/appointments?range=TODAY|WEEK|ALL&q=lan&page=0&size=10 (today, page 0 when empty). */
    @GetMapping
    public ResponseEntity<ApiResponse<DoctorAppointmentListResponse>> list(
            @AuthenticationPrincipal AuthenticatedUser user,
            @RequestParam(defaultValue = "TODAY") DoctorAppointmentService.Range range,
            @RequestParam(required = false) String q,
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer size) {
        return ok(doctorAppointmentService.list(user, range, q, page, size));
    }

    @GetMapping("/{appointmentId}")
    public ResponseEntity<ApiResponse<DoctorAppointmentDetailResponse>> detail(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.detail(user, appointmentId, ClientIp.of(http)));
    }

    /** "Call in" the checked-in patient: the visit moves from waiting to in exam. */
    @PostMapping("/{appointmentId}/start")
    public ResponseEntity<ApiResponse<DoctorAppointmentDetailResponse>> startExam(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.startExam(user, appointmentId, ClientIp.of(http)));
    }

    /** Allergies and current medicines of the patient, for prescribing in this visit. */
    @GetMapping("/{appointmentId}/prescribing-context")
    public ResponseEntity<ApiResponse<PrescribingContextResponse>> prescribingContext(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.prescribingContext(user, appointmentId, ClientIp.of(http)));
    }

    /** The called patient did not come in: back to the end of the waiting queue. */
    @PostMapping("/{appointmentId}/not-present")
    public ResponseEntity<ApiResponse<DoctorAppointmentDetailResponse>> patientNotPresent(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.patientNotPresent(user, appointmentId, ClientIp.of(http)));
    }

    /** UC-26: saves the exam note as a draft, or completes the visit when {@code complete} is true. */
    @PutMapping("/{appointmentId}/exam")
    public ResponseEntity<ApiResponse<DoctorAppointmentDetailResponse>> saveExam(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            @Valid @RequestBody SaveExamRequest request,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.saveExam(user, appointmentId, request, ClientIp.of(http)));
    }

    @PutMapping("/{appointmentId}/care-note")
    public ResponseEntity<ApiResponse<DoctorAppointmentDetailResponse>> saveCareNote(
            @AuthenticationPrincipal AuthenticatedUser user,
            @PathVariable Integer appointmentId,
            @Valid @RequestBody SaveCareNoteRequest request,
            HttpServletRequest http) {
        return ok(doctorAppointmentService.saveCareNote(user, appointmentId, request, ClientIp.of(http)));
    }

    private static <T> ResponseEntity<ApiResponse<T>> ok(T payload) {
        return ResponseEntity.ok(ApiResponse.<T>builder()
                .success(true)
                .message("Request successful")
                .payload(payload)
                .build());
    }
}

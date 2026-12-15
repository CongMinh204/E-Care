package com.ecare.backend.controller;

import com.ecare.backend.dto.ApiResponse;
import com.ecare.backend.dto.notification.NotificationResponse;
import com.ecare.backend.dto.patient.AppointmentReminderRequest;
import com.ecare.backend.service.AppointmentReminderService;
import com.ecare.backend.service.CurrentActor;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.validation.Valid;
import lombok.RequiredArgsConstructor;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

@RestController
@RequestMapping("/api/v1/doctor/patients")
@RequiredArgsConstructor
public class AppointmentReminderController {
    private final AppointmentReminderService reminders;

    @PostMapping("/{patientId}/appointment-reminders")
    public ResponseEntity<ApiResponse<NotificationResponse>> send(
            @PathVariable Integer patientId, @Valid @RequestBody AppointmentReminderRequest body,
            HttpServletRequest request) {
        var notification = reminders.send(CurrentActor.fromRequest(request), patientId, body);
        return ResponseEntity.status(HttpStatus.CREATED).body(
                ApiResponse.<NotificationResponse>builder()
                        .success(true)
                        .message("Appointment reminder sent")
                        .payload(notification)
                        .build()
        );
    }
}

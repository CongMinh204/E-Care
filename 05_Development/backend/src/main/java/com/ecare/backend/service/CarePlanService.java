package com.ecare.backend.service;

import com.ecare.backend.dto.careplan.CarePlanResponse;
import com.ecare.backend.dto.careplan.CreateCarePlanRequest;
import com.ecare.backend.dto.careplan.UpdateCarePlanRequest;
import com.ecare.backend.entity.CarePlan;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.CarePlanRepository;
import com.ecare.backend.repository.DoctorRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.time.LocalDate;
import java.util.List;
import java.util.Set;

/**
 * Care Plan management (UC-16).
 * Per BR-06, care plans only store goals/notes and never auto-create appointments.
 */
@Service
@RequiredArgsConstructor
public class CarePlanService {

    private static final Set<String> VALID_CARE_PLAN_STATUSES = Set.of("Active", "Closed");

    private final CarePlanRepository carePlanRepository;
    private final PatientAccessService patientAccessService;
    private final DoctorRepository doctorRepository;
    private final AuditLogService auditLogService;

    @Transactional(readOnly = true)
    public List<CarePlanResponse> listCarePlans(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireResponsibleDoctor(actor, patient);

        List<CarePlan> plans = carePlanRepository.findByPatientPatientIdOrderByStartDateDesc(patientId);

        auditLogService.record(
                actor.userId(),
                "VIEW_CARE_PLANS",
                "Patient",
                patientId.longValue(),
                "Viewed care plans",
                actor.ipAddress()
        );

        return plans.stream().map(plan -> this.toResponse(plan)).toList();
    }

    @Transactional
    public CarePlanResponse createCarePlan(CurrentActor actor, Integer patientId,
                                           CreateCarePlanRequest request) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        Integer doctorId = patientAccessService.requireResponsibleDoctor(actor, patient);
        validateDateRange(request.startDate(), request.endDate());

        CarePlan carePlan = CarePlan.builder()
                .patient(patient)
                .doctorId(doctorId)
                .treatmentGoals(request.treatmentGoals().trim())
                .dietExerciseNotes(request.dietExerciseNotes())
                .startDate(request.startDate())
                .endDate(request.endDate())
                .status("Active")
                .build();

        CarePlan saved = carePlanRepository.save(carePlan);

        auditLogService.record(
                actor.userId(),
                "CREATE_CARE_PLAN",
                "CarePlan",
                saved.getCarePlanId() == null ? null : saved.getCarePlanId().longValue(),
                patientId,
                "Created care plan for patient " + patientId,
                actor.ipAddress()
        );

        return toResponse(saved);
    }

    @Transactional
    public CarePlanResponse updateCarePlan(CurrentActor actor, Integer carePlanId,
                                           UpdateCarePlanRequest request) {
        CarePlan carePlan = carePlanRepository.findById(carePlanId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Care plan not found"));

        patientAccessService.requireResponsibleDoctor(actor, carePlan.getPatient());

        if (!VALID_CARE_PLAN_STATUSES.contains(request.status())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Status must be Active or Closed");
        }
        validateDateRange(request.startDate(), request.endDate());

        AuditDiff diff = new AuditDiff()
                .change("treatment goals", carePlan.getTreatmentGoals(), request.treatmentGoals())
                .change("diet/exercise notes", carePlan.getDietExerciseNotes(), request.dietExerciseNotes())
                .change("start date", carePlan.getStartDate(), request.startDate())
                .change("end date", carePlan.getEndDate(), request.endDate())
                .change("status", carePlan.getStatus(), request.status());
        carePlan.setTreatmentGoals(request.treatmentGoals().trim());
        carePlan.setDietExerciseNotes(request.dietExerciseNotes());
        carePlan.setStartDate(request.startDate());
        carePlan.setEndDate(request.endDate());
        carePlan.setStatus(request.status());

        CarePlan saved = carePlanRepository.save(carePlan);

        auditLogService.record(
                actor.userId(),
                "UPDATE_CARE_PLAN",
                "CarePlan",
                saved.getCarePlanId().longValue(),
                saved.getPatient().getPatientId(),
                "Updated care plan: " + diff.build("no field changed"),
                actor.ipAddress()
        );

        return toResponse(saved);
    }

    private void validateDateRange(LocalDate startDate, LocalDate endDate) {
        if (endDate != null && endDate.isBefore(startDate)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "endDate must not be before startDate");
        }
    }

    private CarePlanResponse toResponse(CarePlan plan) {
        String doctorName = doctorRepository.findDoctorFullName(plan.getDoctorId()).orElse(null);
        return new CarePlanResponse(
                plan.getCarePlanId(),
                plan.getPatient().getPatientId(),
                plan.getDoctorId(),
                doctorName,
                plan.getTreatmentGoals(),
                plan.getDietExerciseNotes(),
                plan.getStartDate(),
                plan.getEndDate(),
                plan.getStatus()
        );
    }
}

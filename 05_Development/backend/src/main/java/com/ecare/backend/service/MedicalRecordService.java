package com.ecare.backend.service;

import com.ecare.backend.dto.medicalrecord.AppointmentSummaryDto;
import com.ecare.backend.dto.medicalrecord.ChronicConditionResponse;
import com.ecare.backend.dto.medicalrecord.CompletedVisitVitalsResponse;
import com.ecare.backend.dto.medicalrecord.CreateChronicConditionRequest;
import com.ecare.backend.dto.medicalrecord.LatestVitalsResponse;
import com.ecare.backend.dto.medicalrecord.LatestCompletedVisitResponse;
import com.ecare.backend.dto.medicalrecord.MedicalRecordResponse;
import com.ecare.backend.dto.medicalrecord.PrimaryFamilyContactResponse;
import com.ecare.backend.dto.medicalrecord.UpdateChronicConditionRequest;
import com.ecare.backend.dto.medicalrecord.UpdateMedicalRecordRequest;
import com.ecare.backend.entity.ChronicCondition;
import com.ecare.backend.entity.MedicalRecord;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.AppointmentRepository;
import com.ecare.backend.repository.ChronicConditionRepository;
import com.ecare.backend.repository.MedicalRecordRepository;
import com.ecare.backend.repository.FamilyLinkRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.PageRequest;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import java.math.BigDecimal;
import java.util.List;
import java.util.Set;

@Service
@RequiredArgsConstructor
public class MedicalRecordService {

    private static final Set<String> VALID_CONDITION_STATUSES = Set.of("Active", "Resolved");

    private final MedicalRecordRepository medicalRecordRepository;
    private final ChronicConditionRepository chronicConditionRepository;
    private final PatientAccessService patientAccessService;
    private final AppointmentRepository appointmentRepository;
    private final AuditLogService auditLogService;
    private final VitalReadingRepository vitalReadingRepository;
    private final FamilyLinkRepository familyLinkRepository;

    @Transactional(readOnly = true)
    public LatestVitalsResponse getLatestVitals(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireCanViewMedicalRecord(actor, patient);

        List<VitalReading> readings = vitalReadingRepository.findLatestWatchForPatient(
                patientId, PageRequest.of(0, 1));
        auditLogService.record(
                actor.userId(), "VIEW_VITAL_READING", "Patient", patientId.longValue(),
                "Viewed latest saved watch vital reading for patient " + patientId, actor.ipAddress());

        return toLatestVitals(patientId, readings);
    }

    @Transactional(readOnly = true)
    public LatestVitalsResponse getLatestExamVitals(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireCanViewMedicalRecord(actor, patient);

        var vitals = appointmentRepository.findLatestCompletedForPatient(patientId)
                .map(appointment -> completedVisitVitals(patientId, appointment.getAppointmentId()))
                .orElse(null);
        auditLogService.record(
                actor.userId(), "VIEW_VITAL_READING", "Patient", patientId.longValue(),
                "Viewed latest completed examination vital reading for patient " + patientId, actor.ipAddress());

        return vitals == null ? null : new LatestVitalsResponse(
                patientId, vitals.heartRate(), vitals.spo2(), vitals.measuredAt());
    }

    private LatestVitalsResponse toLatestVitals(Integer patientId, List<VitalReading> readings) {
        if (readings.isEmpty()) {
            return null;
        }
        VitalReading reading = readings.getFirst();
        return new LatestVitalsResponse(patientId, positive(reading.getHeartRate()),
                positive(reading.getSpo2()), reading.getMeasuredAt());
    }

    @Transactional(readOnly = true)
    public MedicalRecordResponse getMedicalRecord(CurrentActor actor, Integer patientId) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);

        // Enforce UC-14 whitelist: only the responsible doctor or an accepted family member.
        patientAccessService.requireCanViewMedicalRecord(actor, patient);
        var primaryContact = primaryFamilyContact(actor, patientId);

        MedicalRecord record = medicalRecordRepository.findByPatientPatientId(patientId).orElse(null);
        if (record == null) {
            // No record saved yet: visits exist independently, so still return them with empty record fields.
            List<AppointmentSummaryDto> appointments = appointmentRepository.findRecentAppointments(patientId);
            auditLogService.record(actor.userId(), "VIEW_MEDICAL_RECORD", "Patient", patientId.longValue(),
                    "Viewed medical record for patient " + patientId + " (no record saved yet)", actor.ipAddress());
            return new MedicalRecordResponse(null, patientId, null, null, null, null, null, null,
                    List.of(), appointments, latestCompletedVisit(actor, patientId), primaryContact);
        }

        List<ChronicConditionResponse> conditions = chronicConditionRepository
                .findByMedicalRecordMedicalRecordId(record.getMedicalRecordId())
                .stream()
                .map(condition -> this.toConditionResponse(condition))
                .toList();

        List<AppointmentSummaryDto> appointments = appointmentRepository.findRecentAppointments(patientId);

        auditLogService.record(
                actor.userId(),
                "VIEW_MEDICAL_RECORD",
                "MedicalRecord",
                record.getMedicalRecordId().longValue(),
                "Viewed medical record for patient " + patientId,
                actor.ipAddress()
        );

        return toRecordResponse(record, conditions, appointments, latestCompletedVisit(actor, patientId), primaryContact);
    }

    @Transactional
    public MedicalRecordResponse updateMedicalRecord(CurrentActor actor, Integer patientId,
                                                     UpdateMedicalRecordRequest request) {

        Patient patient = patientAccessService.findPatientOrThrow(patientId);

        // Kiểm tra người thực hiện có phải bác sĩ phụ trách bệnh nhân này không; ném ngoại lệ nếu không đúng
        patientAccessService.requireResponsibleDoctor(actor, patient);
        var primaryContact = primaryFamilyContact(actor, patientId);

        MedicalRecord record = medicalRecordRepository.findByPatientPatientId(patientId)
                .orElseGet(() -> MedicalRecord.builder().patient(patient).build());

        AuditDiff diff = new AuditDiff()
                .change("blood type", record.getBloodType(), request.bloodType())
                .change("allergies", record.getAllergies(), request.allergies())
                .change("past diagnoses", record.getPastDiagnoses(), request.pastDiagnoses())
                .change("height cm", record.getHeightCm(), request.heightCm())
                .change("weight kg", record.getWeightKg(), request.weightKg());

        record.setBloodType(request.bloodType());
        record.setAllergies(request.allergies());
        record.setPastDiagnoses(request.pastDiagnoses());
        record.setHeightCm(request.heightCm());
        record.setWeightKg(request.weightKg());
        record.setUpdatedBy(actor.userId());

        MedicalRecord saved = medicalRecordRepository.save(record);

        auditLogService.record(
                actor.userId(),
                "UPDATE_MEDICAL_RECORD",
                "MedicalRecord",
                saved.getMedicalRecordId() == null ? null : saved.getMedicalRecordId().longValue(),
                patientId,
                "Updated medical record of patient " + patientId + ": " + diff.build("no field changed"),
                actor.ipAddress()
        );

        List<ChronicConditionResponse> conditions = saved.getMedicalRecordId() == null
                ? List.of()
                : chronicConditionRepository.findByMedicalRecordMedicalRecordId(saved.getMedicalRecordId())
                        .stream()
                        .map(condition -> this.toConditionResponse(condition))
                        .toList();

        List<AppointmentSummaryDto> appointments = appointmentRepository.findRecentAppointments(patientId);

        return toRecordResponse(saved, conditions, appointments, latestCompletedVisit(actor, patientId), primaryContact);
    }

    @Transactional
    public ChronicConditionResponse addChronicCondition(CurrentActor actor, Integer patientId,
                                                        CreateChronicConditionRequest request) {
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        patientAccessService.requireResponsibleDoctor(actor, patient);

        MedicalRecord record = medicalRecordRepository.findByPatientPatientId(patientId)
                .orElseGet(() -> medicalRecordRepository.save(
                        MedicalRecord.builder()
                                .patient(patient)
                                .updatedBy(actor.userId())
                                .build()
                ));

        String normalizedName = request.conditionName().trim();
        if (record.getMedicalRecordId() != null) {
            boolean duplicateActive = chronicConditionRepository
                    .findByMedicalRecordMedicalRecordIdAndStatus(record.getMedicalRecordId(), "Active")
                    .stream()
                    .anyMatch(existing -> existing.getConditionName() != null
                            && existing.getConditionName().trim().equalsIgnoreCase(normalizedName));
            if (duplicateActive) {
                throw new ApiException(ErrorCode.DUPLICATE_CHRONIC_CONDITION, "An active chronic condition with this name already exists");
            }
        }

        ChronicCondition condition = ChronicCondition.builder()
                .medicalRecord(record)
                .conditionName(normalizedName)
                .diagnosedDate(request.diagnosedDate())
                .severity(request.severity())
                .notes(request.notes())
                .status("Active")
                .createdBy(actor.userId())
                .build();

        ChronicCondition saved = chronicConditionRepository.save(condition);

        auditLogService.record(
                actor.userId(),
                "CREATE_CHRONIC_CONDITION",
                "ChronicCondition",
                saved.getConditionId() == null ? null : saved.getConditionId().longValue(),
                patientId,
                "Added chronic condition " + saved.getConditionName() + " for patient " + patientId,
                actor.ipAddress()
        );

        return toConditionResponse(saved);
    }

    @Transactional
    public ChronicConditionResponse updateChronicCondition(CurrentActor actor, Integer conditionId,
                                                           UpdateChronicConditionRequest request) {
                                                                
        ChronicCondition condition = chronicConditionRepository.findById(conditionId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Chronic condition not found"));

        Patient patient = condition.getMedicalRecord().getPatient();
        patientAccessService.requireResponsibleDoctor(actor, patient);

        if (!VALID_CONDITION_STATUSES.contains(request.status())) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Status must be Active or Resolved");
        }

        String normalizedName = request.conditionName().trim();
        if ("Active".equals(request.status()) && condition.getMedicalRecord().getMedicalRecordId() != null) {
            boolean duplicateActive = chronicConditionRepository
                    .findByMedicalRecordMedicalRecordIdAndStatus(
                            condition.getMedicalRecord().getMedicalRecordId(), "Active")
                    .stream()
                    .anyMatch(existing -> !existing.getConditionId().equals(condition.getConditionId())
                            && existing.getConditionName() != null
                            && existing.getConditionName().trim().equalsIgnoreCase(normalizedName));
            if (duplicateActive) {
                throw new ApiException(ErrorCode.DUPLICATE_CHRONIC_CONDITION, "An active chronic condition with this name already exists");
            }
        }

        AuditDiff diff = new AuditDiff()
                .change("condition", condition.getConditionName(), normalizedName)
                .change("diagnosed date", condition.getDiagnosedDate(), request.diagnosedDate())
                .change("severity", condition.getSeverity(), request.severity())
                .change("notes", condition.getNotes(), request.notes())
                .change("status", condition.getStatus(), request.status());
        condition.setConditionName(normalizedName);
        condition.setDiagnosedDate(request.diagnosedDate());
        condition.setSeverity(request.severity());
        condition.setNotes(request.notes());
        condition.setStatus(request.status());

        ChronicCondition saved = chronicConditionRepository.save(condition);

        auditLogService.record(
                actor.userId(),
                "UPDATE_CHRONIC_CONDITION",
                "ChronicCondition",
                saved.getConditionId().longValue(),
                patient.getPatientId(),
                "Updated chronic condition: " + diff.build("no field changed"),
                actor.ipAddress()
        );

        return toConditionResponse(saved);
    }

    private LatestCompletedVisitResponse latestCompletedVisit(CurrentActor actor, Integer patientId) {
        // Internal examination notes remain restricted to doctors.
        if (!actor.isDoctor()) return null;
        return appointmentRepository.findLatestCompletedForPatient(patientId).map(appointment -> {
            var doctor = appointment.getDoctor();
            return new LatestCompletedVisitResponse(
                    appointment.getAppointmentId(), doctor.getDoctorId(), doctor.getUser().getFullName(),
                    doctor.getSpecialty(), appointment.getScheduledStart(), appointment.getCheckInTime(),
                    appointment.getReason(), appointment.getSymptoms(), appointment.getFindings(),
                    appointment.getDiagnosis(), appointment.getConclusion(), appointment.getAdvice(),
                    appointment.getSuggestedReexamDate(),
                    completedVisitVitals(patientId, appointment.getAppointmentId()));
        }).orElse(null);
    }

    private PrimaryFamilyContactResponse primaryFamilyContact(CurrentActor actor, Integer patientId) {
        if (!actor.isDoctor()) return null;
        var contacts = familyLinkRepository.findAcceptedPrimaryContactsByPatientId(patientId);
        if (contacts.size() != 1) return null;
        var family = contacts.getFirst().getFamilyMember();
        var user = family.getUser();
        return new PrimaryFamilyContactResponse(
                contactValue(user.getFullName()), contactValue(family.getAddress()), contactValue(user.getPhone()));
    }

    private static String contactValue(String value) {
        return value == null || value.isBlank() ? null : value;
    }

    private CompletedVisitVitalsResponse completedVisitVitals(Integer patientId, Integer appointmentId) {
        return vitalReadingRepository.findFirstByAppointmentIdOrderByIdDesc(appointmentId)
                .filter(reading -> reading.getPatient() != null
                        && patientId.equals(reading.getPatient().getPatientId())
                        && appointmentId.equals(reading.getAppointmentId())
                        && reading.getDevice() == null)
                .map(reading -> new CompletedVisitVitalsResponse(
                        positive(reading.getHeartRate()), positive(reading.getSystolicBp()),
                        positive(reading.getDiastolicBp()), positive(reading.getTemperature()),
                        positive(reading.getSpo2()), reading.getMeasuredAt()))
                .orElse(null);
    }

    private static Integer positive(Integer value) {
        return value != null && value > 0 ? value : null;
    }

    private static BigDecimal positive(BigDecimal value) {
        return value != null && value.signum() > 0 ? value : null;
    }

    private MedicalRecordResponse toRecordResponse(MedicalRecord record,
                                                   List<ChronicConditionResponse> conditions,
                                                   List<AppointmentSummaryDto> appointments,
                                                   LatestCompletedVisitResponse latestCompletedVisit,
                                                   PrimaryFamilyContactResponse primaryFamilyContact) {
        return new MedicalRecordResponse(
                record.getMedicalRecordId(),
                record.getPatient().getPatientId(),
                record.getBloodType(),
                record.getAllergies(),
                record.getPastDiagnoses(),
                record.getHeightCm(),
                record.getWeightKg(),
                record.getUpdatedBy(),
                conditions,
                appointments,
                latestCompletedVisit,
                primaryFamilyContact
        );
    }

    private ChronicConditionResponse toConditionResponse(ChronicCondition condition) {
        return new ChronicConditionResponse(
                condition.getConditionId(),
                condition.getMedicalRecord().getMedicalRecordId(),
                condition.getConditionName(),
                condition.getDiagnosedDate(),
                condition.getSeverity(),
                condition.getNotes(),
                condition.getStatus(),
                condition.getCreatedBy()
        );
    }
}

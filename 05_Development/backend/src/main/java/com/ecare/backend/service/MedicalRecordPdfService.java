package com.ecare.backend.service;

import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.entity.User;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.PrescriptionItemRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import com.ecare.backend.repository.UserRepository;
import java.time.Clock;
import java.util.Comparator;
import java.util.List;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
@RequiredArgsConstructor
public class MedicalRecordPdfService {
    private final PatientAccessService patientAccessService;
    private final MedicalRecordService medicalRecordService;
    private final UserRepository userRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final PrescriptionItemRepository prescriptionItemRepository;
    private final AuditLogService auditLogService;
    private final Clock clinicClock;

    @Transactional(readOnly = true)
    public byte[] export(CurrentActor actor, Integer patientId) {
        patientAccessService.requireDoctorId(actor);
        var record = medicalRecordService.getMedicalRecord(actor, patientId);
        Patient patient = patientAccessService.findPatientOrThrow(patientId);
        User user = userRepository.findById(patient.getUserId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient account not found"));
        var visit = record.latestCompletedVisit();
        List<PrescriptionItem> medicines = List.of();
        if (visit != null) {
            var prescriptions = prescriptionRepository.findByAppointmentIdIn(List.of(visit.appointmentId())).stream()
                    .filter(p -> patientId.equals(p.getPatient().getPatientId())).toList();
            if (!prescriptions.isEmpty()) {
                var ids = prescriptions.stream().map(p -> p.getPrescriptionId()).toList();
                medicines = prescriptionItemRepository.findByPrescriptionPrescriptionIdIn(ids).stream()
                        .filter(PrescriptionItem::isCurrent)
                        .sorted(Comparator.comparing(PrescriptionItem::getItemId)).toList();
            }
        }
        String html = MedicalRecordPdfTemplate.render(patient, user, record, medicines, clinicClock);
        byte[] pdf = PdfRenderer.renderMedicalRecord(html);
        // Before a record is saved the export still has the patient's details and latest visit.
        if (record.medicalRecordId() == null) {
            auditLogService.record(actor.userId(), "EXPORT_MEDICAL_RECORD", "Patient",
                    patientId.longValue(), null, actor.ipAddress());
        } else {
            auditLogService.record(actor.userId(), "EXPORT_MEDICAL_RECORD", "MedicalRecord",
                    record.medicalRecordId().longValue(), null, actor.ipAddress());
        }
        return pdf;
    }
}

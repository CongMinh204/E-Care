package com.ecare.backend.service;

import com.ecare.backend.dto.careorder.CreateNursingCareOrderRequest;
import com.ecare.backend.dto.careorder.DoctorPatientOption;
import com.ecare.backend.dto.careorder.NursingCareOrderDetailResponse;
import com.ecare.backend.dto.careorder.NursingCareOrderDetailResponse.OrderMedicationDoseItem;
import com.ecare.backend.dto.careorder.NursingCareOrderDetailResponse.VitalReadingItem;
import com.ecare.backend.dto.careorder.NursingCareOrderResponse;
import com.ecare.backend.dto.careorder.RecordOrderVitalsRequest;
import com.ecare.backend.dto.careorder.SaveOrderResultRequest;
import com.ecare.backend.dto.caretask.NextAvailableResponse;
import com.ecare.backend.entity.Doctor;
import com.ecare.backend.entity.MedicationDose;
import com.ecare.backend.entity.Nurse;
import com.ecare.backend.entity.NursingCareOrder;
import com.ecare.backend.entity.Patient;
import com.ecare.backend.entity.PrescriptionItem;
import com.ecare.backend.entity.User;
import com.ecare.backend.entity.UserStatus;
import com.ecare.backend.entity.VitalReading;
import com.ecare.backend.exception.ApiException;
import com.ecare.backend.exception.ErrorCode;
import com.ecare.backend.repository.DoctorRepository;
import com.ecare.backend.repository.MedicationDoseRepository;
import com.ecare.backend.repository.NurseRepository;
import com.ecare.backend.repository.NursingCareOrderRepository;
import com.ecare.backend.repository.PatientRepository;
import com.ecare.backend.repository.PrescriptionRepository;
import com.ecare.backend.repository.UserRepository;
import com.ecare.backend.repository.VitalReadingRepository;
import java.math.BigDecimal;
import java.time.Duration;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.Period;
import java.time.format.DateTimeFormatter;
import java.util.Comparator;
import java.util.List;
import java.util.Map;
import java.util.Objects;
import java.util.Set;
import java.util.function.Function;
import java.util.stream.Collectors;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/** Nursing care order creation, auto-assignment and nurse execution (UC-58, UC-59, UC-61, UC-21). */
@Service
@RequiredArgsConstructor
public class NursingCareOrderService {

    public static final String STATUS_OPEN = "Open";
    public static final String STATUS_COMPLETED = "Completed";

    private static final DateTimeFormatter TIME_FMT = DateTimeFormatter.ofPattern("dd/MM/yyyy HH:mm");
    private static final DateTimeFormatter HOUR_FMT = DateTimeFormatter.ofPattern("HH:mm");

    private final NursingCareOrderRepository orderRepository;
    private final NurseRepository nurseRepository;
    private final DoctorRepository doctorRepository;
    private final PatientRepository patientRepository;
    private final UserRepository userRepository;
    private final VitalReadingRepository vitalReadingRepository;
    private final MedicationDoseRepository medicationDoseRepository;
    private final PrescriptionRepository prescriptionRepository;
    private final NotificationService notificationService;
    private final AuditLogService auditLogService;

    /** Patients for whom the current doctor is the responsible doctor (BR-01, DR_TaoYLenh). */
    @Transactional(readOnly = true)
    public List<DoctorPatientOption> listResponsiblePatients(CurrentActor actor) {
        Doctor doctor = requireDoctor(actor);
        List<Patient> patients = patientRepository.findByResponsibleDoctorId(doctor.getDoctorId());
        Set<Integer> userIds = patients.stream().map(Patient::getUserId).collect(Collectors.toSet());
        Map<Integer, User> users = userIds.isEmpty()
                ? Map.of()
                : userRepository.findAllById(userIds).stream()
                        .collect(Collectors.toMap(User::getUserId, Function.identity()));

        return patients.stream()
                .map(p -> {
                    User u = users.get(p.getUserId());
                    String name = u != null ? u.getFullName() : p.getPatientCode();
                    return new DoctorPatientOption(p.getPatientId(), p.getPatientCode(), name);
                })
                .sorted(Comparator.comparing(DoctorPatientOption::fullName, String.CASE_INSENSITIVE_ORDER))
                .toList();
    }

    @Transactional(readOnly = true)
    public List<NursingCareOrderResponse> listForDoctor(CurrentActor actor) {
        Doctor doctor = requireDoctor(actor);
        List<NursingCareOrder> orders = orderRepository.findByDoctorIdOrderByScheduledStartDesc(doctor.getDoctorId());
        Map<Integer, User> patientUsers = loadPatientUsers(orders);
        return orders.stream()
                .map(o -> toResponse(o, resolvePatientName(o.getPatient(), patientUsers)))
                .toList();
    }

    @Transactional(readOnly = true)
    public NursingCareOrderDetailResponse getDetailForDoctor(Integer orderId, CurrentActor actor) {
        Doctor doctor = requireDoctor(actor);
        NursingCareOrder order = orderRepository.findDetailedById(orderId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Nursing care order not found"));
        if (!Objects.equals(order.getDoctor().getDoctorId(), doctor.getDoctorId())) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return buildDetailResponse(order);
    }

    @Transactional
    public synchronized NursingCareOrderResponse createOrder(
            CreateNursingCareOrderRequest request, CurrentActor actor) {
        Doctor doctor = requireDoctor(actor);
        Patient patient = patientRepository.findById(request.patientId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Patient not found"));

        if (!Objects.equals(patient.getResponsibleDoctorId(), doctor.getDoctorId())) {
            throw new ApiException(ErrorCode.NOT_RESPONSIBLE_DOCTOR);
        }

        LocalDateTime now = LocalDateTime.now();
        LocalDateTime start = request.scheduledStart();
        LocalDateTime end = request.scheduledEnd();
        if (start == null || end == null || !end.isAfter(start)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Scheduled end must be after scheduled start");
        }

        Nurse assignedNurse = autoAssignNurse(start, end, now);

        NursingCareOrder order = new NursingCareOrder();
        order.setPatient(patient);
        order.setDoctor(doctor);
        order.setAssignedNurse(assignedNurse);
        order.setOrderTitle(request.orderTitle().trim());
        order.setOrderType(request.orderType().trim());
        order.setInstructions(request.instructions().trim());
        order.setScheduledStart(start);
        order.setScheduledEnd(end);
        order.setRequiresVitals(request.requiresVitals());
        order.setRequiresMedAdmin(request.requiresMedAdmin());
        order.setStatus(STATUS_OPEN);
        NursingCareOrder saved = orderRepository.save(order);

        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();

        notificationService.send(
                assignedNurse.getUser().getUserId(),
                "NURSING_ORDER_ASSIGNED",
                "Y lệnh chăm sóc mới",
                "BS. " + doctor.getUser().getFullName() + " đã chỉ định \"" + saved.getOrderTitle()
                        + "\" cho " + patientName + " lúc " + start.format(TIME_FMT) + ".",
                "NursingCareOrder",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "CREATE_CARE_ORDER",
                "NursingCareOrder",
                saved.getId().longValue(),
                "Created care order for patientId=" + patient.getPatientId() + ", nurseId=" + assignedNurse.getId(),
                actor.ipAddress());

        return toResponse(saved, patientName);
    }

    @Transactional(readOnly = true)
    public List<NursingCareOrderResponse> listForNurse(String status, CurrentActor actor) {
        Nurse nurse = requireNurse(actor);
        List<NursingCareOrder> orders = STATUS_COMPLETED.equalsIgnoreCase(status)
                ? orderRepository.findByNurseIdAndStatusOrderByCheckOutDesc(nurse.getId(), STATUS_COMPLETED)
                : orderRepository.findByNurseIdAndStatusOrderByStartAsc(nurse.getId(), STATUS_OPEN);
        Map<Integer, User> patientUsers = loadPatientUsers(orders);
        return orders.stream()
                .map(o -> toResponse(o, resolvePatientName(o.getPatient(), patientUsers)))
                .toList();
    }

    @Transactional
    public NursingCareOrderDetailResponse getDetailForNurse(Integer orderId, CurrentActor actor) {
        Nurse nurse = requireNurse(actor);
        NursingCareOrder order = loadOwnedNurseOrder(orderId, nurse.getId());

        auditLogService.record(
                actor.userId(),
                "VIEW_PATIENT_CARE_INFO",
                "Patient",
                order.getPatient().getPatientId().longValue(),
                "Nurse viewed NursingCareOrder #" + order.getId(),
                actor.ipAddress());

        return buildDetailResponse(order);
    }

    @Transactional
    public NursingCareOrderDetailResponse checkIn(Integer orderId, CurrentActor actor) {
        Nurse nurse = requireNurse(actor);
        NursingCareOrder order = loadOwnedNurseOrder(orderId, nurse.getId());

        if (!STATUS_OPEN.equals(order.getStatus()) || order.getCheckInTime() != null) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Order cannot be checked in");
        }

        order.setCheckInTime(LocalDateTime.now());
        NursingCareOrder saved = orderRepository.save(order);
        return buildDetailResponse(saved);
    }

    /** LM-04: Manual vital reading saved to VitalReading; does NOT trigger automated alerts. */
    @Transactional
    public NursingCareOrderDetailResponse recordVitals(
            Integer orderId, RecordOrderVitalsRequest request, CurrentActor actor) {
        Nurse nurse = requireNurse(actor);
        NursingCareOrder order = loadOwnedNurseOrder(orderId, nurse.getId());
        ensureCheckedIn(order);

        if (!Boolean.TRUE.equals(order.getRequiresVitals())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "This order does not require vital signs");
        }
        if (request.heartRate() == null && request.spo2() == null
                && request.systolicBp() == null && request.diastolicBp() == null
                && request.temperature() == null) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "At least one vital measurement is required");
        }
        if (request.heartRate() != null && request.heartRate() <= 0) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "Heart rate must be positive");
        }
        if (request.spo2() != null
                && (request.spo2().compareTo(BigDecimal.ZERO) < 0
                        || request.spo2().compareTo(new BigDecimal("100")) > 0)) {
            throw new ApiException(ErrorCode.VALIDATION_ERROR, "SpO2 must be between 0 and 100");
        }

        User nurseUser = userRepository.findById(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.UNAUTHENTICATED));

        VitalReading reading = new VitalReading();
        reading.setPatient(order.getPatient());
        reading.setDevice(null);
        reading.setNursingCareOrder(order);
        reading.setRecordedBy(nurseUser);
        reading.setHeartRate(request.heartRate());
        reading.setSpo2(request.spo2());
        reading.setSystolicBp(request.systolicBp());
        reading.setDiastolicBp(request.diastolicBp());
        reading.setTemperature(request.temperature());
        reading.setIsSimulated(false);
        reading.setMeasuredAt(LocalDateTime.now());
        vitalReadingRepository.save(reading);

        return buildDetailResponse(order);
    }

    /** BR-04: Nurse confirms medication dose only while checked in and within order window. */
    @Transactional
    public NursingCareOrderDetailResponse confirmDose(Integer orderId, Long doseId, CurrentActor actor) {
        Nurse nurse = requireNurse(actor);
        NursingCareOrder order = loadOwnedNurseOrder(orderId, nurse.getId());
        ensureCheckedIn(order);

        if (!Boolean.TRUE.equals(order.getRequiresMedAdmin())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "This order does not require medication administration");
        }

        Integer prescriptionId = medicationDoseRepository.findPrescriptionIdByDoseId(doseId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Medication dose not found"));
        prescriptionRepository.findByIdForUpdate(prescriptionId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Prescription not found"));
        MedicationDose dose = medicationDoseRepository.findById(doseId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Medication dose not found"));

        if (!Objects.equals(dose.getPatient().getPatientId(), order.getPatient().getPatientId())) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        boolean inWindow = !dose.getScheduledAt().isBefore(order.getScheduledStart())
                && !dose.getScheduledAt().isAfter(order.getScheduledEnd());
        if (!inWindow) {
            throw new ApiException(ErrorCode.DOSE_OUT_OF_ORDER_WINDOW);
        }
        if (!"Pending".equals(dose.getStatus())) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Dose is already processed");
        }

        dose.setStatus("Taken");
        dose.setConfirmedAt(LocalDateTime.now());
        dose.setConfirmedBy(actor.userId());
        medicationDoseRepository.save(dose);
        auditLogService.recordInTransaction(actor.userId(), "CONFIRM_MEDICATION_DOSE", "MedicationDose",
                doseId, "Nurse confirmed dose during care order " + orderId, actor.ipAddress());

        return buildDetailResponse(order);
    }

    @Transactional
    public NursingCareOrderDetailResponse saveResult(
            Integer orderId, SaveOrderResultRequest request, CurrentActor actor) {
        Nurse nurse = requireNurse(actor);
        NursingCareOrder order = loadOwnedNurseOrder(orderId, nurse.getId());
        ensureCheckedIn(order);

        order.setResultNotes(trimToNull(request.resultNotes()));
        NursingCareOrder saved = orderRepository.save(order);
        return buildDetailResponse(saved);
    }

    @Transactional
    public NursingCareOrderDetailResponse checkOut(Integer orderId, CurrentActor actor) {
        Nurse nurse = requireNurse(actor);
        NursingCareOrder order = loadOwnedNurseOrder(orderId, nurse.getId());
        ensureCheckedIn(order);

        if (order.getResultNotes() == null || order.getResultNotes().isBlank()) {
            throw new ApiException(ErrorCode.TASK_RESULT_REQUIRED, "Result notes are required before check-out");
        }
        if (Boolean.TRUE.equals(order.getRequiresVitals())
                && !vitalReadingRepository.existsByNursingCareOrder_Id(order.getId())) {
            throw new ApiException(ErrorCode.TASK_RESULT_REQUIRED, "At least one vital reading is required before check-out");
        }

        if (Boolean.TRUE.equals(order.getRequiresMedAdmin())) {
            List<MedicationDose> doses = medicationDoseRepository
                    .findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(
                            order.getPatient().getPatientId(),
                            order.getScheduledStart(),
                            order.getScheduledEnd());
            String summary = doses.stream()
                    .filter(d -> "Taken".equals(d.getStatus()))
                    .map(d -> {
                        PrescriptionItem item = d.getPrescriptionItem();
                        String med = item != null ? item.getMedicineName() + " " + item.getDosage() : "Thuốc";
                        return med + " (" + d.getScheduledAt().format(HOUR_FMT) + ")";
                    })
                    .collect(Collectors.joining("; "));
            order.setMedicationAdminRecord(summary.isEmpty() ? null : summary);
        }

        LocalDateTime now = LocalDateTime.now();
        order.setCheckOutTime(now);
        order.setStatus(STATUS_COMPLETED);
        NursingCareOrder saved = orderRepository.save(order);

        User patientUser = userRepository.findById(saved.getPatient().getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : saved.getPatient().getPatientCode();

        notificationService.send(
                saved.getDoctor().getUser().getUserId(),
                "NURSING_ORDER_COMPLETED",
                "Y lệnh chăm sóc đã hoàn tất",
                "Điều dưỡng " + nurse.getUser().getFullName() + " đã hoàn tất y lệnh \""
                        + saved.getOrderTitle() + "\" cho bệnh nhân " + patientName + ".",
                "NursingCareOrder",
                saved.getId().longValue());

        auditLogService.record(
                actor.userId(),
                "COMPLETE_CARE_ORDER",
                "NursingCareOrder",
                saved.getId().longValue(),
                "Nurse completed care order at " + now,
                actor.ipAddress());

        return buildDetailResponse(saved);
    }

    private Nurse autoAssignNurse(LocalDateTime reqStart, LocalDateTime reqEnd, LocalDateTime now) {
        List<Nurse> activeNurses = nurseRepository.findAllByUserStatus(UserStatus.Active);
        if (activeNurses.isEmpty()) {
            throw new ApiException(
                    ErrorCode.NO_AVAILABLE_NURSE,
                    ErrorCode.NO_AVAILABLE_NURSE.getDefaultMessage(),
                    new NextAvailableResponse(null, null));
        }

        List<Integer> nurseIds = activeNurses.stream().map(Nurse::getId).toList();
        Map<Integer, List<NursingCareOrder>> ordersByNurse = orderRepository
                .findByAssignedNurseIdInAndStatus(nurseIds, STATUS_OPEN)
                .stream()
                .collect(Collectors.groupingBy(o -> o.getAssignedNurse().getId()));

        LocalDate targetDate = reqStart.toLocalDate();

        List<Nurse> freeNurses = activeNurses.stream()
                .filter(n -> !isNurseBusy(ordersByNurse.getOrDefault(n.getId(), List.of()), reqStart, reqEnd, now))
                .toList();

        if (!freeNurses.isEmpty()) {
            return freeNurses.stream()
                    .min(Comparator
                            .comparingLong((Nurse n) -> ordersByNurse.getOrDefault(n.getId(), List.of()).stream()
                                    .filter(o -> o.getScheduledStart().toLocalDate().equals(targetDate))
                                    .count())
                            .thenComparing(Nurse::getId))
                    .orElseThrow();
        }

        long durationMinutes = Math.max(1L, Duration.between(reqStart, reqEnd).toMinutes());
        LocalDateTime earliestAvailable = null;

        for (Nurse n : activeNurses) {
            LocalDateTime candidate = computeNextAvailableNurse(
                    ordersByNurse.getOrDefault(n.getId(), List.of()), reqStart, durationMinutes, now);
            if (earliestAvailable == null || candidate.isBefore(earliestAvailable)) {
                earliestAvailable = candidate;
            }
        }

        long waitSeconds = earliestAvailable != null ? Duration.between(reqStart, earliestAvailable).getSeconds() : 60L;
        long waitMinutes = Math.max(1L, (waitSeconds + 59) / 60);

        throw new ApiException(
                ErrorCode.NO_AVAILABLE_NURSE,
                ErrorCode.NO_AVAILABLE_NURSE.getDefaultMessage(),
                new NextAvailableResponse(waitMinutes, earliestAvailable));
    }

    private static boolean isNurseBusy(
            List<NursingCareOrder> openOrders, LocalDateTime reqStart, LocalDateTime reqEnd, LocalDateTime now) {
        for (NursingCareOrder o : openOrders) {
            boolean overlaps = o.getScheduledStart().isBefore(reqEnd) && o.getScheduledEnd().isAfter(reqStart);
            if (overlaps) {
                return true;
            }
            boolean checkedIn = o.getCheckInTime() != null && o.getCheckOutTime() == null;
            if (checkedIn && !reqStart.isAfter(now)) {
                return true;
            }
        }
        return false;
    }

    private static LocalDateTime computeNextAvailableNurse(
            List<NursingCareOrder> openOrders, LocalDateTime reqStart, long durationMinutes, LocalDateTime now) {
        LocalDateTime candidateStart = reqStart;
        List<NursingCareOrder> sorted = openOrders.stream()
                .sorted(Comparator.comparing(NursingCareOrder::getScheduledStart))
                .toList();

        for (NursingCareOrder o : sorted) {
            LocalDateTime candidateEnd = candidateStart.plusMinutes(durationMinutes);
            boolean overlaps = o.getScheduledStart().isBefore(candidateEnd)
                    && o.getScheduledEnd().isAfter(candidateStart);
            boolean checkedIn = o.getCheckInTime() != null && o.getCheckOutTime() == null;
            if (overlaps && o.getScheduledEnd().isAfter(candidateStart)) {
                candidateStart = o.getScheduledEnd();
            } else if (checkedIn && !candidateStart.isAfter(now)) {
                LocalDateTime fallbackEnd = o.getScheduledEnd().isAfter(now)
                        ? o.getScheduledEnd()
                        : now.plusMinutes(15);
                if (fallbackEnd.isAfter(candidateStart)) {
                    candidateStart = fallbackEnd;
                }
            }
        }
        return candidateStart;
    }

    private Doctor requireDoctor(CurrentActor actor) {
        if (!actor.isDoctor()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        Integer doctorId = doctorRepository.findDoctorIdByUserId(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND));
        return doctorRepository.findById(doctorId)
                .orElseThrow(() -> new ApiException(ErrorCode.DOCTOR_NOT_FOUND));
    }

    private Nurse requireNurse(CurrentActor actor) {
        if (!actor.isNurse()) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return nurseRepository.findByUser_UserId(actor.userId())
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Nurse profile not found"));
    }

    private NursingCareOrder loadOwnedNurseOrder(Integer orderId, Integer nurseId) {
        NursingCareOrder order = orderRepository.findDetailedById(orderId)
                .orElseThrow(() -> new ApiException(ErrorCode.NOT_FOUND, "Nursing care order not found"));
        if (order.getAssignedNurse() == null || !Objects.equals(order.getAssignedNurse().getId(), nurseId)) {
            throw new ApiException(ErrorCode.FORBIDDEN);
        }
        return order;
    }

    private static void ensureCheckedIn(NursingCareOrder order) {
        if (!STATUS_OPEN.equals(order.getStatus())
                || order.getCheckInTime() == null
                || order.getCheckOutTime() != null) {
            throw new ApiException(ErrorCode.INVALID_TASK_STATE, "Nurse must be checked in on an open order");
        }
    }

    private NursingCareOrderDetailResponse buildDetailResponse(NursingCareOrder order) {
        Patient patient = order.getPatient();
        User patientUser = userRepository.findById(patient.getUserId()).orElse(null);
        String patientName = patientUser != null ? patientUser.getFullName() : patient.getPatientCode();
        Integer age = patient.getDateOfBirth() != null
                ? Period.between(patient.getDateOfBirth(), LocalDate.now()).getYears()
                : null;

        List<VitalReadingItem> vitals = vitalReadingRepository
                .findByNursingCareOrder_IdOrderByMeasuredAtDesc(order.getId())
                .stream()
                .map(v -> new VitalReadingItem(
                        v.getId(),
                        v.getHeartRate(),
                        v.getSpo2(),
                        v.getSystolicBp(),
                        v.getDiastolicBp(),
                        v.getTemperature(),
                        v.getMeasuredAt()))
                .toList();

        List<OrderMedicationDoseItem> doses = Boolean.TRUE.equals(order.getRequiresMedAdmin())
                ? medicationDoseRepository
                        .findByPatientPatientIdAndScheduledAtBetweenOrderByScheduledAtAsc(
                                patient.getPatientId(), order.getScheduledStart(), order.getScheduledEnd())
                        .stream()
                        .map(d -> {
                            PrescriptionItem item = d.getPrescriptionItem();
                            return new OrderMedicationDoseItem(
                                    d.getDoseId(),
                                    item != null ? item.getMedicineName() : "Thuốc",
                                    item != null ? item.getDosage() : "",
                                    item != null ? item.getUnit() : "",
                                    d.getScheduledAt(),
                                    d.getStatus(),
                                    d.getConfirmedAt());
                        })
                        .toList()
                : List.of();

        Nurse nurse = order.getAssignedNurse();
        return new NursingCareOrderDetailResponse(
                order.getId(),
                patient.getPatientId(),
                patientName,
                patient.getPatientCode(),
                age,
                patient.getAddress(),
                order.getDoctor().getDoctorId(),
                order.getDoctor().getUser() != null ? order.getDoctor().getUser().getFullName() : "",
                nurse != null ? nurse.getId() : null,
                nurse != null && nurse.getUser() != null ? nurse.getUser().getFullName() : null,
                order.getOrderTitle(),
                order.getOrderType(),
                order.getInstructions(),
                order.getScheduledStart(),
                order.getScheduledEnd(),
                Boolean.TRUE.equals(order.getRequiresVitals()),
                Boolean.TRUE.equals(order.getRequiresMedAdmin()),
                order.getStatus(),
                order.getCheckInTime(),
                order.getCheckOutTime(),
                order.getResultNotes(),
                order.getMedicationAdminRecord(),
                vitals,
                doses);
    }

    private Map<Integer, User> loadPatientUsers(List<NursingCareOrder> orders) {
        Set<Integer> userIds = orders.stream()
                .map(o -> o.getPatient().getUserId())
                .collect(Collectors.toSet());
        if (userIds.isEmpty()) {
            return Map.of();
        }
        return userRepository.findAllById(userIds).stream()
                .collect(Collectors.toMap(User::getUserId, Function.identity()));
    }

    private static String resolvePatientName(Patient patient, Map<Integer, User> users) {
        User u = users.get(patient.getUserId());
        return u != null ? u.getFullName() : patient.getPatientCode();
    }

    private static NursingCareOrderResponse toResponse(NursingCareOrder o, String patientName) {
        Nurse nurse = o.getAssignedNurse();
        return new NursingCareOrderResponse(
                o.getId(),
                o.getPatient().getPatientId(),
                patientName,
                o.getPatient().getPatientCode(),
                o.getPatient().getAddress(),
                o.getDoctor().getDoctorId(),
                o.getDoctor().getUser() != null ? o.getDoctor().getUser().getFullName() : "",
                nurse != null ? nurse.getId() : null,
                nurse != null && nurse.getUser() != null ? nurse.getUser().getFullName() : null,
                o.getOrderTitle(),
                o.getOrderType(),
                o.getInstructions(),
                o.getScheduledStart(),
                o.getScheduledEnd(),
                Boolean.TRUE.equals(o.getRequiresVitals()),
                Boolean.TRUE.equals(o.getRequiresMedAdmin()),
                o.getStatus(),
                o.getCheckInTime(),
                o.getCheckOutTime(),
                o.getResultNotes(),
                o.getMedicationAdminRecord());
    }

    private static String trimToNull(String value) {
        if (value == null) {
            return null;
        }
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }
}
